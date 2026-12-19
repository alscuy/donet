import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { Crown, Heart, Image as ImageIcon, ListMusic, MessageSquareText, Play, Sparkles, Target, Trophy, Users } from 'lucide-react'
import { api } from '@/lib/api'
import { connectSocket, disconnectSocket, isSocketSupported } from '@/lib/socket'
import type { OverlayData, QueueItem } from '@/lib/types'
import { cn, formatDate, formatIdr, percent } from '@/lib/utils'
import { ProviderIcon } from '@/components/BrandIcons'

type DonationEvent = {
  donationId: string
  reference: string
  donorName: string
  amountIdr: number
  message: string | null
  isAnonymous: boolean
  level: string | null
  createdAt: string
  actions?: Array<{ name: string; type: string }>
  donorSocials?: { youtube?: string; tiktok?: string } | null
}

const slugTypes: Record<string, string> = {
  donation: 'DONATION_ALERT',
  goals: 'GOAL',
  media: 'MEDIA',
  playlist: 'PLAYLIST',
  'top-supporter': 'TOP_SUPPORTER',
  'recent-donor': 'RECENT_DONOR',
  achievement: 'ACHIEVEMENT',
  challenge: 'CHALLENGE',
  leaderboard: 'LEADERBOARD',
  'live-chat': 'LIVE_CHAT',
  qr: 'QR_CODE',
}

function getSpotifyEmbed(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null
  try {
    const url = new URL(rawUrl.trim())
    if (!url.hostname.includes('spotify.com')) return null
    const parts = url.pathname.split('/').filter(Boolean)
    const offset = parts[0] === 'embed' ? 1 : 0
    const kind = parts[offset]
    const id = parts[offset + 1]?.split('?')[0]
    if (!kind || !id || !['track', 'album', 'playlist', 'episode', 'show'].includes(kind)) return null
    return `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`
  } catch {
    return null
  }
}

function SpotifyPlayer({ url, title }: { url: string; title: string }) {
  const [loaded, setLoaded] = useState(false)
  const [started, setStarted] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  return (
    <div className="relative h-full w-full min-h-[152px] aspect-[16/9] rounded-xl bg-[#0B0B0B] overflow-hidden">
      <iframe
        ref={iframeRef}
        src={url}
        title={title}
        className="h-full w-full"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
        onLoad={() => setLoaded(true)}
      />
      {!started && loaded ? (
        <button
          type="button"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-xl bg-[#0B0B0B]/90 backdrop-blur-sm"
          onClick={() => {
            setStarted(true)
            void iframeRef.current?.contentWindow?.postMessage('play', '*')
          }}
        >
          <Play className="h-8 w-8 fill-white text-white" />
          <span className="text-sm font-semibold text-white">Click to play music</span>
        </button>
      ) : null}
      {!loaded ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/10 border-t-white" />
        </div>
      ) : null}
    </div>
  )
}

type LiveChatData = {
  messages: Array<{
    id: string
    platform: 'YOUTUBE' | 'TIKTOK' | 'DONET'
    author: string
    avatar: string | null
    message: string
    timestamp: string
    badge?: string | null
  }>
  sources: Array<{ platform: 'YOUTUBE' | 'TIKTOK'; configured: boolean; live: boolean; label: string }>
}

function animationClass(animation: string) {
  if (animation === 'fade') return 'animate-in fade-in duration-500'
  if (animation === 'zoom') return 'animate-in zoom-in-95 duration-500'
  if (animation === 'bounce') return 'animate-bounce'
  if (animation === 'slide-down') return 'animate-in slide-in-from-top-6 fade-in duration-500'
  if (animation === 'none') return ''
  return 'animate-in slide-in-from-bottom-6 fade-in duration-500'
}

function mediaFrame(item: QueueItem) {
  const media = item.media
  if (media.provider === 'YOUTUBE' && media.embedUrl) {
    return (
      <iframe
        src={media.embedUrl}
        title={media.title ?? 'Media'}
        className="h-full w-full"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    )
  }
  if (media.provider === 'TIKTOK' && media.videoId) {
    return (
      <iframe
        src={media.embedUrl}
        title={media.title ?? 'TikTok video'}
        className="h-full w-full"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    )
  }
  if ((media.provider as string) === 'SPOTIFY') {
    const embed = media.embedUrl?.includes('/embed/') ? media.embedUrl : getSpotifyEmbed(media.url)
    if (embed) {
      return (
        <SpotifyPlayer url={embed} title={media.title ?? 'Spotify'} />
      )
    }
  }
  if (media.kind === 'IMAGE') {
    return <img src={media.url} alt={media.title ?? 'Shared image'} decoding="async" className="h-full w-full object-contain" />
  }
  if (media.kind === 'VIDEO') {
    return <video key={media.url} src={media.url} className="h-full w-full object-contain" autoPlay loop muted playsInline controls />
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <ImageIcon className="h-8 w-8 opacity-40" />
      <p className="px-4 text-sm font-semibold">{media.title ?? 'Untitled media'}</p>
      <p className="text-xs opacity-55">Open the original link to view this media.</p>
    </div>
  )
}


function NowPlayingCard({ nowPlaying }: { nowPlaying: NonNullable<OverlayData['nowPlaying']> }) {
  const track = nowPlaying.track
  if (!track?.title) return null
  return (
    <div className="mt-3 flex items-center gap-3 rounded-[16px] border border-white/10 bg-black/35 px-3 py-2 backdrop-blur">
      {track.albumArt ? <img src={track.albumArt} alt="" loading="lazy" decoding="async" className="h-10 w-10 rounded-lg object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 text-xs font-bold text-white">SP</div>}
      <div className="min-w-0 flex-1">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-white/55">{nowPlaying.isPlaying ? 'Now playing' : 'Last played'} <span className="inline-flex items-center gap-1 normal-case tracking-normal"><ProviderIcon provider="SPOTIFY" className="h-3 w-3" />Spotify</span></p>
        <p className="truncate text-[13px] font-semibold text-white">{track.title}</p>
        {track.artist ? <p className="truncate text-xs text-white/65">{track.artist}</p> : null}
      </div>
    </div>
  )
}
export function OverlayPage() {
  const { slug = '', token = '' } = useParams()
  const queryClient = useQueryClient()
  const expectedType = slugTypes[slug] ?? ''
  const [alerts, setAlerts] = useState<DonationEvent[]>([])
  const [liveAchievement, setLiveAchievement] = useState<{ name: string; description: string; icon: string; color: string; supporter: string } | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const seenDonationIdsRef = useRef<Set<string>>(new Set())
  const seenDonationIdsReadyRef = useRef(false)
  const overlayTypeRef = useRef<string | undefined>(undefined)
  const soundRef = useRef<string | null | undefined>(undefined)
  const chatScrollRef = useRef<HTMLDivElement | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['overlay', token],
    queryFn: () => api.get<OverlayData>(`/overlay/${token}`),
    enabled: Boolean(token),
    refetchInterval: isSocketSupported() ? 60_000 : 8_000,
    retry: 1,
  })

  const { data: liveChat } = useQuery({
    queryKey: ['overlay-chat', token],
    queryFn: () => api.get<LiveChatData>(`/overlay/${token}/chat`),
    enabled: Boolean(token) && (data?.type === 'LIVE_CHAT' || expectedType === 'LIVE_CHAT'),
    refetchInterval: 5000,
    retry: 1,
  })

  const config = data?.config
  const accent = normaliseAccent(String(config?.theme?.accent ?? data?.creator.accentColor ?? '#F4F4F2'))
  const textColor = String(config?.theme?.text ?? '#F5F5F3')
  const background = String(config?.theme?.background ?? 'rgba(11,11,11,0.86)')
  const baseDurationSec = config?.durationSec ?? data?.rules?.alertDurationSec ?? 8
  const font = config?.font ?? 'Plus Jakarta Sans'

  useEffect(() => {
    overlayTypeRef.current = data?.type
  }, [data?.type])

  useEffect(() => {
    soundRef.current = config?.sound
  }, [config?.sound])

  useEffect(() => {
    seenDonationIdsRef.current = new Set()
    seenDonationIdsReadyRef.current = false
  }, [token])

  const alertDurationRules = data?.rules?.alertDurationRules ?? []
  const mediaDurationRules = data?.rules?.mediaDurationRules ?? []

  const activeAlertDurationSec = useMemo(() => {
    const current = alerts[0]
    if (!current) return baseDurationSec
    let matchedDuration = baseDurationSec
    let highestThreshold = -1
    for (const rule of alertDurationRules) {
      if (current.amountIdr >= rule.minAmountIdr && rule.minAmountIdr > highestThreshold) {
        highestThreshold = rule.minAmountIdr
        matchedDuration = rule.durationSec
      }
    }
    return matchedDuration
  }, [alerts, baseDurationSec, alertDurationRules])

  const activeMediaDurationSec = useMemo(() => {
    const playing = data?.queue.find((item) => item.status === 'PLAYING' || item.status === 'PAUSED') ?? data?.queue[0]
    if (!playing?.media) return data?.rules?.mediaMaxDurationSec ?? 300
    const amount = playing.media.donationAmount ?? 0
    const stepAmount = data?.rules?.mediaDurationStepAmount ?? 25000
    const stepSec = data?.rules?.mediaDurationStepSec ?? 10
    let matchedDuration = 0
    if (stepAmount > 0 && stepSec > 0 && amount > 0) {
      matchedDuration = Math.floor(amount / stepAmount) * stepSec
    }
    if (matchedDuration <= 0) {
      matchedDuration = data?.rules?.mediaMaxDurationSec ?? 300
      let highestThreshold = -1
      for (const rule of mediaDurationRules) {
        if (amount >= rule.minAmountIdr && rule.minAmountIdr > highestThreshold) {
          highestThreshold = rule.minAmountIdr
          matchedDuration = rule.durationSec
        }
      }
    }
    const minDur = data?.rules?.mediaMinDurationSec ?? 0
    const maxDur = data?.rules?.mediaMaxDurationSec ?? matchedDuration
    return Math.min(maxDur, Math.max(minDur, matchedDuration))
  }, [data?.queue, mediaDurationRules, data?.rules?.mediaMinDurationSec, data?.rules?.mediaMaxDurationSec, data?.rules?.mediaDurationStepAmount, data?.rules?.mediaDurationStepSec])

  useEffect(() => {
    document.body.classList.add('overlay-page')
    document.documentElement.classList.add('overlay-page')
    document.title = `${config?.name ?? 'Overlay'} · DONET`
    return () => {
      document.body.classList.remove('overlay-page')
      document.documentElement.classList.remove('overlay-page')
    }
  }, [config?.name])

  useEffect(
    () => () => {
      audioRef.current?.pause()
      audioRef.current = null
    },
    [],
  )

  useEffect(() => {
    if (!config?.font) return
    const id = 'donet-overlay-font'
    const existing = document.getElementById(id) as HTMLLinkElement | null
    if (['Inter', 'Plus Jakarta Sans', 'JetBrains Mono'].includes(config.font)) {
      existing?.remove()
      return
    }
    const family = config.font.replace(/ /g, '+')
    const href = `https://fonts.googleapis.com/css2?family=${family}:wght@400;600;700;800&display=swap`
    if (existing) {
      if (existing.href === href) return
      existing.remove()
    }
    const link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = href
    document.head.appendChild(link)
    return () => link.remove()
  }, [config?.font])

  useEffect(() => {
    if (!token) return
    const socket = connectSocket()
    if (!socket) return
    const onConnect = () => socket.emit('overlay:subscribe', token)
    socket.on('connect', onConnect)
    if (socket.connected) socket.emit('overlay:subscribe', token)

    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: ['overlay', token] })
    }

    const onDonation = (payload: DonationEvent) => {
      seenDonationIdsRef.current.add(payload.donationId)
      setAlerts((current) => [...current, payload].slice(-10))
      if (overlayTypeRef.current === 'DONATION_ALERT' && soundRef.current) {
        try {
          if (!audioRef.current) audioRef.current = new Audio(soundRef.current)
          audioRef.current.currentTime = 0
          void audioRef.current.play().catch(() => undefined)
        } catch {
          /* audio may require a user gesture */
        }
      }
      refresh()
    }
    const onAchievement = (payload: { achievements?: Array<{ name: string; description: string; icon: string; color: string }>; donorName?: string }) => {
      const first = payload.achievements?.[0]
      if (first) setLiveAchievement({ ...first, supporter: payload.donorName ?? 'Supporter' })
      refresh()
    }

    socket.on('donation:new', onDonation)
    socket.on('donation:action', onDonation)
    socket.on('goal:updated', refresh)
    socket.on('achievement:unlocked', onAchievement)
    socket.on('media:queue', refresh)
    socket.on('overlay:config', refresh)

    return () => {
      socket.off('connect', onConnect)
      socket.off('donation:new', onDonation)
      socket.off('donation:action', onDonation)
      socket.off('goal:updated', refresh)
      socket.off('achievement:unlocked', onAchievement)
      socket.off('media:queue', refresh)
      socket.off('overlay:config', refresh)
      disconnectSocket()
    }
  }, [token, queryClient])

  // Polling-based alert trigger for serverless deployments (runs alongside optional Socket.IO)
  useEffect(() => {
    if (!data || data.type !== 'DONATION_ALERT') return
    const list = data.alertDonations ?? data.recentDonations
    const seen = seenDonationIdsRef.current
    if (!seenDonationIdsReadyRef.current) {
      list.forEach((d) => seen.add(d.id))
      seenDonationIdsReadyRef.current = true
      return
    }
    const fresh = list.filter((d) => !seen.has(d.id))
    if (!fresh.length) return
    fresh.forEach((d) => seen.add(d.id))
    const mapped: DonationEvent[] = fresh.reverse().map((d) => ({
      donationId: d.id,
      reference: d.reference,
      donorName: d.donorName,
      amountIdr: d.amountIdr,
      message: d.message,
      isAnonymous: d.isAnonymous,
      level: d.supporterLevel,
      createdAt: d.paidAt ?? d.createdAt,
      donorSocials: d.donorSocials,
    }))
    setAlerts((current) => [...current, ...mapped].slice(-10))
    if (soundRef.current) {
      try {
        if (!audioRef.current) audioRef.current = new Audio(soundRef.current)
        audioRef.current.currentTime = 0
        void audioRef.current.play().catch(() => undefined)
      } catch {
        /* audio may require user gesture */
      }
    }
  }, [data])

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight
    }
  }, [liveChat?.messages])

  useEffect(() => {
    if (!alerts.length || activeAlertDurationSec <= 0) return
    const timer = window.setTimeout(() => setAlerts((current) => current.slice(1)), activeAlertDurationSec * 1000)
    return () => window.clearTimeout(timer)
  }, [alerts, activeAlertDurationSec])

  const playingMediaId = data?.type === 'MEDIA' ? (data.queue.find((item) => item.status === 'PLAYING')?.id ?? null) : null
  const activeMediaDurationSecRef = useRef(activeMediaDurationSec)
  activeMediaDurationSecRef.current = activeMediaDurationSec
  useEffect(() => {
    if (!token || !playingMediaId) return
    const ms = Math.max(3, activeMediaDurationSecRef.current) * 1000
    const timer = window.setTimeout(() => {
      void api.post(`/overlay/${token}/media/${playingMediaId}/complete`, {}).catch(() => undefined)
      void queryClient.invalidateQueries({ queryKey: ['overlay', token] })
    }, ms)
    return () => window.clearTimeout(timer)
  }, [token, playingMediaId, queryClient])

  useEffect(() => {
    if (!liveAchievement) return
    const timer = window.setTimeout(() => setLiveAchievement(null), Math.max(6, baseDurationSec) * 1000)
    return () => window.clearTimeout(timer)
  }, [liveAchievement, baseDurationSec])

  // Keep the first refetch result fresh if the slug does not match, without flashing wrong content.
  useEffect(() => {
    if (data && expectedType && data.type !== expectedType) void refetch()
  }, [data, expectedType, refetch])

  const recent = data?.recentDonations ?? []
  const currentAlert = alerts[0] ?? null

  const content = useMemo(() => {
    if (!data) return null
    const type = data.type
    const frameStyle = { background, borderColor: `${accent}33`, color: textColor }

    if (type === 'DONATION_ALERT') {
      const donation = currentAlert
      if (!donation) return null
      return (
        <div className={cn('rounded-3xl border px-7 py-6 shadow-2xl backdrop-blur-md', animationClass(config?.animation ?? 'slide-up'))} style={frameStyle}>
          <div className="text-center">
            <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.24em]" style={{ color: accent }}>
              <Heart className="h-3.5 w-3.5" />
              New donation
            </div>
            <div className="mt-2 flex items-center gap-2">
              <p className="text-3xl font-extrabold leading-tight">{donation.donorName}</p>
              {Number(donation.amountIdr) >= 10000 && donation.donorSocials?.youtube ? <span className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 text-xs font-bold text-white/80">YT</span> : null}
              {Number(donation.amountIdr) >= 10000 && donation.donorSocials?.tiktok ? <span className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 text-xs font-bold text-white/80">TT</span> : null}
            </div>
            <p className="mt-1 text-2xl font-extrabold" style={{ color: accent }}>{formatIdr(donation.amountIdr)}</p>
            {donation.level ? <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em]" style={{ color: accent }}>{donation.level}</p> : null}
            {donation.message ? <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed opacity-90">“{donation.message}”</p> : null}
            {donation.actions?.length ? (
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {donation.actions.map((action, index) => (
                  <span key={`${action.name}-${index}`} className="rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-[0.08em]" style={{ background: `${accent}22`, color: accent }}>
                    {action.name}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )
    }

    if (type === 'GOAL') {
      const goals = data.goals.slice(0, 3)
      if (!goals.length) return null
      return (
        <div className="space-y-2.5">
          {goals.map((goal) => {
            const progress = percent(goal.currentAmount, goal.targetAmount)
            return (
              <div key={goal.id} className="rounded-2xl border px-5 py-4 shadow-xl backdrop-blur-md" style={frameStyle}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Target className="h-4 w-4" style={{ color: accent }} />
                    <p className="text-sm font-bold">{goal.title}</p>
                  </div>
                  <span className="text-xs font-bold" style={{ color: accent }}>{Math.round(progress)}%</span>
                </div>
                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${progress}%`, background: accent }} />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs opacity-75">
                  <span>{formatIdr(goal.currentAmount)}</span>
                  <span>{formatIdr(goal.targetAmount)}</span>
                </div>
              </div>
            )
          })}
        </div>
      )
    }

    if (type === 'MEDIA') {
      const playing = data.queue.find((item) => item.status === 'PLAYING') ?? data.queue.find((item) => item.status === 'PAUSED')
      if (!playing) return <div className="hidden" />
      return (
        <div className="overflow-hidden rounded-2xl border shadow-2xl" style={{ borderColor: `${accent}33`, background }}>
          <div className="flex items-center justify-between gap-2 px-4 py-2.5" style={{ borderBottom: `1px solid ${accent}22` }}>
            <div className="flex items-center gap-2">
              <Play className="h-3.5 w-3.5" style={{ color: accent }} />
              <p className="text-xs font-bold uppercase tracking-[0.14em]" style={{ color: accent }}>
                {playing.status === 'PAUSED' ? 'Paused' : 'Supporter media'}
              </p>
            </div>
            <span className="text-xs opacity-60">{playing.media.provider}</span>
          </div>
          <div className={cn('w-full bg-black', (playing.media.provider as string) === 'SPOTIFY' ? 'h-[160px]' : 'aspect-video')} style={{ color: textColor }}>
            {mediaFrame(playing)}
          </div>
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{playing.media.title ?? 'Untitled media'}</p>
              {playing.media.message ? <p className="mt-0.5 line-clamp-2 text-xs italic opacity-70">“{playing.media.message}”</p> : null}
            </div>
            {data.rules ? (
              <span className="shrink-0 rounded-md border border-white/15 px-2 py-0.5 text-xs opacity-65">
                {activeMediaDurationSec}s{' · '}{playing.media.provider}
              </span>
            ) : null}
          </div>
        </div>
      )
    }

    if (type === 'PLAYLIST') {
      const items = data.playlist?.items ?? []
      const spotifyPlaylistEmbed = getSpotifyEmbed(config?.theme?.spotifyPlaylistUrl)
      if (!items.length && !spotifyPlaylistEmbed) return null
      return (
        <div className="space-y-3 rounded-2xl border px-5 py-4 shadow-xl backdrop-blur-md" style={frameStyle}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4" style={{ color: accent }} />
              <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>
                {spotifyPlaylistEmbed ? 'Spotify Playlist & Queue' : 'Up next'}
              </p>
            </div>
            <span className="text-xs opacity-60">{data.playlist?.shuffle ? 'Shuffle' : 'In order'}</span>
          </div>
          {spotifyPlaylistEmbed ? (
            <div className="overflow-hidden rounded-xl border border-white/10 bg-black/50">
              <iframe
                src={spotifyPlaylistEmbed}
                title="Spotify playlist"
                className="h-[152px] w-full"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
              />
            </div>
          ) : null}
          {items.length ? (
            <div className="space-y-1.5">
              {items.slice(0, data.rules?.mediaMaxItems ?? 6).map((item, index) => (
                <div key={item.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5" style={{ background: `${accent}0d` }}>
                  <span className="w-4 text-center text-xs font-bold opacity-50">{index + 1}</span>
                  {item.media?.thumbnailUrl ? <img src={item.media.thumbnailUrl} alt="" loading="lazy" decoding="async" className="h-8 w-12 rounded object-cover" /> : null}
                  <p className="min-w-0 flex-1 truncate text-xs font-semibold">{item.media?.title ?? 'Untitled media'}</p>
                  <span className="text-xs opacity-50">{item.media?.provider}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )
    }

    if (type === 'LIVE_CHAT') {
      const messages = liveChat?.messages ?? []
      if (!messages.length) return null
      const sources = (liveChat?.sources ?? []).filter((s) => s.configured)
      return (
        <div className="flex flex-col rounded-2xl border px-4 py-4 shadow-xl backdrop-blur-md" style={{ ...frameStyle, height: config?.height ?? 520 }}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4" style={{ color: accent }} />
              <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>Double-Stream Chat</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {sources.map((src) => (
                <span
                  key={src.platform}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold',
                    src.platform === 'YOUTUBE' ? 'bg-red-500/20 text-red-200' : 'bg-cyan-500/20 text-cyan-200',
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', src.live ? 'bg-emerald-400 animate-pulse' : 'bg-white/40')} />
                  {src.platform === 'YOUTUBE' ? 'YT' : 'TT'}
                </span>
              ))}
            </div>
          </div>
          <div ref={chatScrollRef} className="hide-scrollbar flex-1 space-y-2 overflow-y-auto pr-1">
            {!messages.length ? (
              <div className="flex h-full flex-col items-center justify-center text-center opacity-60">
                <MessageSquareText className="h-6 w-6" />
                <p className="mt-2 text-xs font-semibold">Waiting for live chat</p>
                <p className="mt-0.5 text-xs">Add your YouTube & TikTok live links in Overlay Studio.</p>
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className="flex items-start gap-2 rounded-xl px-2.5 py-2" style={{ background: `${accent}0f` }}>
                  <span
                    className={cn(
                      'mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-xs font-extrabold uppercase tracking-wider',
                      msg.platform === 'YOUTUBE'
                        ? 'bg-red-500/25 text-red-200'
                        : msg.platform === 'TIKTOK'
                          ? 'bg-cyan-500/25 text-cyan-200'
                          : 'bg-amber-400/25 text-amber-200',
                    )}
                  >
                    {msg.platform === 'YOUTUBE' ? 'YT' : msg.platform === 'TIKTOK' ? 'TT' : 'DONET'}
                  </span>
                  <div className="min-w-0 flex-1 text-xs leading-snug">
                    <span className="font-bold" style={{ color: msg.platform === 'DONET' ? accent : textColor }}>
                      {msg.author}
                    </span>
                    {msg.badge ? (
                      <span className="ml-1.5 rounded bg-white/10 px-1 py-0.5 text-xs font-bold" style={{ color: accent }}>
                        {msg.badge}
                      </span>
                    ) : null}
                    <span className="ml-1.5 opacity-90">{msg.message}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )
    }

    if (type === 'TOP_SUPPORTER' || type === 'LEADERBOARD') {
      const supporters = data.topSupporters
      if (!supporters.length) return null
      return (
        <div className="rounded-2xl border px-5 py-4 shadow-xl backdrop-blur-md" style={frameStyle}>
          <div className="mb-3 flex items-center gap-2">
            <Crown className="h-4 w-4" style={{ color: accent }} />
            <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>
              {type === 'LEADERBOARD' ? 'Supporter leaderboard' : 'Top supporters'}
            </p>
          </div>
          <div className="space-y-1.5">
            {supporters.slice(0, type === 'TOP_SUPPORTER' ? 5 : 8).map((supporter) => (
              <div
                key={`${supporter.rank}-${supporter.displayName}`}
                className="flex items-center gap-3 rounded-lg px-2.5 py-2"
                style={{ background: supporter.rank <= 3 ? `${accent}14` : 'transparent' }}
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold"
                  style={supporter.rank === 1 ? { background: '#FFD166', color: '#1a1300' } : { background: `${accent}22`, color: accent }}
                >
                  {supporter.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold">{supporter.displayName}</p>
                  <p className="text-xs opacity-55">
                    {supporter.donationCount} donations{supporter.level ? ` · ${supporter.level.name}` : ''}
                  </p>
                </div>
                <span className="text-xs font-bold" style={{ color: accent }}>{formatIdr(supporter.totalAmount)}</span>
              </div>
            ))}
          </div>
        </div>
      )
    }

    if (type === 'RECENT_DONOR') {
      const donations = recent.slice(0, 6)
      if (!donations.length) return null
      return (
        <div className="rounded-2xl border px-5 py-4 shadow-xl backdrop-blur-md" style={frameStyle}>
          <div className="mb-3 flex items-center gap-2">
            <Heart className="h-4 w-4" style={{ color: accent }} />
            <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>Recent donations</p>
          </div>
          <div className="space-y-2">
            {donations.map((donation) => (
              <div key={donation.id} className="flex items-start gap-2.5">
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5"><p className="truncate text-xs font-bold">{donation.donorName}</p>{Number(donation.amountIdr) >= 10000 && donation.donorSocials?.youtube ? <span className="rounded border border-white/15 px-1 text-xs text-white/70">YT</span> : null}{Number(donation.amountIdr) >= 10000 && donation.donorSocials?.tiktok ? <span className="rounded border border-white/15 px-1 text-xs text-white/70">TT</span> : null}</div>
                    <span className="shrink-0 text-xs font-bold" style={{ color: accent }}>{formatIdr(donation.amountIdr)}</span>
                  </div>
                  {donation.message ? <p className="line-clamp-1 text-xs italic opacity-60">“{donation.message}”</p> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      )
    }

    if (type === 'ACHIEVEMENT') {
      const achievement = liveAchievement ?? data.achievements[0] ?? null
      if (!achievement) return null
      return (
        <div className={cn('rounded-2xl border px-6 py-5 text-center shadow-2xl backdrop-blur-md', animationClass(config?.animation ?? 'slide-up'))} style={frameStyle}>
          <div className="animate-fade-up">
            <span
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
              style={{ background: `${achievement.color || accent}22`, color: achievement.color || accent }}
            >
              <Trophy className="h-7 w-7" />
            </span>
            <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>Achievement unlocked</p>
            <p className="mt-1 text-xl font-extrabold">{achievement.name}</p>
            <p className="mt-1 text-xs opacity-75">{achievement.description}</p>
            <p className="mt-2 text-xs font-semibold" style={{ color: accent }}>{achievement.supporter}</p>
          </div>
        </div>
      )
    }

    if (type === 'CHALLENGE') {
      const challenge = data.challenge
      if (!challenge) return null
      return (
        <div className="rounded-2xl border px-6 py-5 shadow-xl backdrop-blur-md" style={frameStyle}>
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4" style={{ color: accent }} />
                <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>Community challenge</p>
              </div>
              <span className="text-xs opacity-60">{formatDate(challenge.endsAt)}</span>
            </div>
            <p className="mt-2 text-lg font-extrabold">{challenge.title}</p>
            {challenge.description ? <p className="mt-1 line-clamp-2 text-xs opacity-70">{challenge.description}</p> : null}
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${percent(challenge.currentAmount, challenge.targetAmount)}%`, background: accent }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="font-bold" style={{ color: accent }}>{formatIdr(challenge.currentAmount)}</span>
              <span className="opacity-60">of {formatIdr(challenge.targetAmount)}</span>
            </div>
            {challenge.rewardDescription ? (
              <p className="mt-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold" style={{ background: `${accent}14`, color: accent }}>
                Reward: {challenge.rewardDescription}
              </p>
            ) : null}
          </div>
        </div>
      )
    }

    if (type === 'QR_CODE') {
      const url = data.urls?.donationPage
      if (!url) return null
      const qr = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=0&data=${encodeURIComponent(url)}`
      return (
        <div className={cn('rounded-3xl border px-6 py-6 shadow-2xl backdrop-blur-md', animationClass(config?.animation ?? 'fade'))} style={frameStyle}>
          <div className="flex flex-col items-center text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>Scan to donate</p>
            <p className="mt-2 text-2xl font-extrabold">{data.creator.displayName}</p>
            <div className="mt-4 rounded-2xl bg-white p-3">
              <img src={qr} alt="Donation QR code" className="h-52 w-52" loading="eager" />
            </div>
            <p className="mt-3 break-all text-xs opacity-70">{url.replace(/^https?:\/\//, '')}</p>
          </div>
        </div>
      )
    }

    return <EmptyOverlay text="Unknown overlay type" />
  }, [data, config, accent, background, textColor, currentAlert, liveAchievement, recent, liveChat])

  const alignment = config?.alignment === 'left' ? 'flex-start' : config?.alignment === 'right' ? 'flex-end' : 'center'

  if (isLoading) {
    return null
  }

  if (error || !data) {
    return null
  }

  return (
    <div
      className="overlay-page fixed inset-0 flex overflow-hidden p-4"
      style={{ justifyContent: alignment, alignItems: 'center', fontFamily: `'${font}', 'Plus Jakarta Sans', sans-serif`, color: textColor }}
    >
      <div style={{ width: '100%', maxWidth: config?.width ?? 800 }}>{content}</div>
    </div>
  )
}

function normaliseAccent(value: string) {
  // Legacy violet accents from older configs are folded into the monochrome palette.
  if (/^#?8[0-9a-f]{2}7[0-9a-f]{2}f[0-9a-f]{2}$/i.test(value)) return '#F4F4F2'
  return value
}

function EmptyOverlay({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#111]/90 px-5 py-5 text-center text-[#F5F5F3] shadow-xl">
      <p className="text-sm font-bold">{text}</p>
      <p className="mt-1 text-xs text-[#8E8E8E]">Content appears here automatically once it is available.</p>
    </div>
  )
}
