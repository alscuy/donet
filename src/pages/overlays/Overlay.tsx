import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { Crown, Heart, Image as ImageIcon, ListMusic, Play, Sparkles, Target, Trophy, Users } from 'lucide-react'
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
    const embed = media.embedUrl || (media.url ? media.url.replace('open.spotify.com/', 'open.spotify.com/embed/') : '')
    if (embed) {
      return (
        <iframe
          src={embed}
          title={media.title ?? 'Spotify'}
          className="h-full w-full"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
        />
      )
    }
  }
  if (media.kind === 'IMAGE') {
    return <img src={media.url} alt={media.title ?? 'Shared image'} className="h-full w-full object-contain" />
  }
  if (media.kind === 'VIDEO') {
    return <video key={media.url} src={media.url} className="h-full w-full object-contain" autoPlay loop muted playsInline controls />
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <ImageIcon className="h-8 w-8 opacity-40" />
      <p className="px-4 text-sm font-semibold">{media.title ?? 'Untitled media'}</p>
      <p className="text-[10px] opacity-55">Open the original link to view this media.</p>
    </div>
  )
}


function NowPlayingCard({ nowPlaying }: { nowPlaying: NonNullable<OverlayData['nowPlaying']> }) {
  const track = nowPlaying.track
  if (!track?.title) return null
  return (
    <div className="mt-3 flex items-center gap-3 rounded-[16px] border border-white/10 bg-black/35 px-3 py-2 backdrop-blur">
      {track.albumArt ? <img src={track.albumArt} alt="" className="h-10 w-10 rounded-lg object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 text-[9px] font-bold text-white">SP</div>}
      <div className="min-w-0 flex-1">
        <p className="inline-flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-white/55">{nowPlaying.isPlaying ? 'Now playing' : 'Last played'} <span className="inline-flex items-center gap-1 normal-case tracking-normal"><ProviderIcon provider="SPOTIFY" className="h-3 w-3" />Spotify</span></p>
        <p className="truncate text-[12px] font-semibold text-white">{track.title}</p>
        {track.artist ? <p className="truncate text-[10px] text-white/65">{track.artist}</p> : null}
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

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['overlay', token],
    queryFn: () => api.get<OverlayData>(`/overlay/${token}`),
    enabled: Boolean(token),
    refetchInterval: isSocketSupported() ? 60_000 : 10_000,
    retry: 1,
  })

  const config = data?.config
  const accent = normaliseAccent(String(config?.theme?.accent ?? data?.creator.accentColor ?? '#F4F4F2'))
  const textColor = String(config?.theme?.text ?? '#F5F5F3')
  const background = String(config?.theme?.background ?? 'rgba(11,11,11,0.86)')
  const durationSec = config?.durationSec ?? 8
  const font = config?.font ?? 'Plus Jakarta Sans'

  useEffect(() => {
    document.body.classList.add('overlay-page')
    document.documentElement.classList.add('overlay-page')
    document.title = `${config?.name ?? 'Overlay'} · DONET`
    return () => {
      document.body.classList.remove('overlay-page')
      document.documentElement.classList.remove('overlay-page')
    }
  }, [config?.name])

  useEffect(() => {
    if (!config?.font) return
    const id = 'donet-overlay-font'
    const existing = document.getElementById(id) as HTMLLinkElement | null
    if (existing) existing.remove()
    const family = config.font.replace(/ /g, '+')
    const link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = `https://fonts.googleapis.com/css2?family=${family}:wght@400;600;700;800&display=swap`
    document.head.appendChild(link)
    return () => link.remove()
  }, [config?.font])

  useEffect(() => {
    if (!token) return
    const socket = connectSocket()
    if (!socket) return
    socket.on('connect', () => socket.emit('overlay:subscribe', token))
    if (socket.connected) socket.emit('overlay:subscribe', token)

    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: ['overlay', token] })
    }

    const onDonation = (payload: DonationEvent) => {
      setAlerts((current) => [...current, payload].slice(-10))
      if (data?.type === 'DONATION_ALERT' && config?.sound) {
        try {
          if (!audioRef.current) audioRef.current = new Audio(config.sound)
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
      socket.off('donation:new', onDonation)
      socket.off('donation:action', onDonation)
      socket.off('goal:updated', refresh)
      socket.off('achievement:unlocked', onAchievement)
      socket.off('media:queue', refresh)
      socket.off('overlay:config', refresh)
      disconnectSocket()
    }
  }, [token, queryClient, data?.type, config?.sound])

  useEffect(() => {
    if (!alerts.length || durationSec <= 0) return
    const timer = window.setTimeout(() => setAlerts((current) => current.slice(1)), durationSec * 1000)
    return () => window.clearTimeout(timer)
  }, [alerts, durationSec])

  useEffect(() => {
    if (!liveAchievement) return
    const timer = window.setTimeout(() => setLiveAchievement(null), Math.max(6, durationSec) * 1000)
    return () => window.clearTimeout(timer)
  }, [liveAchievement, durationSec])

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
      return (
        <div className={cn('rounded-3xl border px-7 py-6 shadow-2xl backdrop-blur-md', animationClass(config?.animation ?? 'slide-up'))} style={frameStyle}>
          {donation ? (
            <div className="text-center">
              <div className="flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em]" style={{ color: accent }}>
                <Heart className="h-3.5 w-3.5" />
                New donation
              </div>
              <div className="mt-2 flex items-center gap-2">
              <p className="text-3xl font-extrabold leading-tight">{donation.donorName}</p>
              {Number(donation.amountIdr) >= 10000 && donation.donorSocials?.youtube ? <span className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-white/80">YT</span> : null}
              {Number(donation.amountIdr) >= 10000 && donation.donorSocials?.tiktok ? <span className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-white/80">TT</span> : null}
            </div>
              <p className="mt-1 text-2xl font-extrabold" style={{ color: accent }}>{formatIdr(donation.amountIdr)}</p>
              {donation.level ? <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: accent }}>{donation.level}</p> : null}
              {donation.message ? <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed opacity-90">“{donation.message}”</p> : null}
              {donation.actions?.length ? (
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {donation.actions.map((action, index) => (
                    <span key={`${action.name}-${index}`} className="rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ background: `${accent}22`, color: accent }}>
                      {action.name}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl" style={{ background: `${accent}22`, color: accent }}>
                <Heart className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold">Waiting for the next donation</p>
                <p className="text-[11px] opacity-60">Alerts appear automatically after a payment is confirmed.</p>
              </div>
            </div>
          )}
        </div>
      )
    }

    if (type === 'GOAL') {
      const goals = data.goals.slice(0, 3)
      return (
        <div className="space-y-2.5">
          {!goals.length ? <EmptyOverlay text="No active goals" /> : null}
          {goals.map((goal) => {
            const progress = percent(goal.currentAmount, goal.targetAmount)
            return (
              <div key={goal.id} className="rounded-2xl border px-5 py-4 shadow-xl backdrop-blur-md" style={frameStyle}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Target className="h-4 w-4" style={{ color: accent }} />
                    <p className="text-sm font-bold">{goal.title}</p>
                  </div>
                  <span className="text-[11px] font-bold" style={{ color: accent }}>{Math.round(progress)}%</span>
                </div>
                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${progress}%`, background: accent }} />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] opacity-75">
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
      const playing = data.queue.find((item) => item.status === 'PLAYING') ?? data.queue.find((item) => item.status === 'PAUSED') ?? data.queue[0]
      return (
        <div className="overflow-hidden rounded-2xl border shadow-2xl" style={{ borderColor: `${accent}33`, background }}>
          {playing ? (
            <div>
              <div className="flex items-center justify-between gap-2 px-4 py-2.5" style={{ borderBottom: `1px solid ${accent}22` }}>
                <div className="flex items-center gap-2">
                  <Play className="h-3.5 w-3.5" style={{ color: accent }} />
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: accent }}>
                    {playing.status === 'PAUSED' ? 'Paused' : 'Supporter media'}
                  </p>
                </div>
                <span className="text-[10px] opacity-60">{playing.media.provider}</span>
              </div>
              <div className="aspect-video w-full bg-black" style={{ color: textColor }}>
                {mediaFrame(playing)}
              </div>
              <div className="px-4 py-3">
                <p className="truncate text-sm font-bold">{playing.media.title ?? 'Untitled media'}</p>
                {playing.media.message ? <p className="mt-0.5 line-clamp-2 text-[11px] italic opacity-70">“{playing.media.message}”</p> : null}
              </div>
            </div>
          ) : (
            <div className="px-5 py-6 text-center" style={{ color: textColor }}>
              <ListMusic className="mx-auto h-7 w-7 opacity-50" />
              <p className="mt-2 text-sm font-bold">The media queue is empty</p>
              <p className="text-[11px] opacity-60">Approved supporter media plays here automatically.</p>
            </div>
          )}
        </div>
      )
    }

    if (type === 'PLAYLIST') {
      const items = data.playlist?.items ?? []
      return (
        <div className="rounded-2xl border px-5 py-4 shadow-xl backdrop-blur-md" style={frameStyle}>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4" style={{ color: accent }} />
              <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>Up next</p>
            </div>
            <span className="text-[10px] opacity-60">{data.playlist?.shuffle ? 'Shuffle' : 'In order'}</span>
          </div>
          {!items.length ? (
            <p className="py-3 text-center text-[11px] opacity-60">The playlist is empty.</p>
          ) : (
            <div className="space-y-1.5">
              {items.slice(0, 6).map((item, index) => (
                <div key={item.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5" style={{ background: `${accent}0d` }}>
                  <span className="w-4 text-center text-[10px] font-bold opacity-50">{index + 1}</span>
                  {item.media?.thumbnailUrl ? <img src={item.media.thumbnailUrl} alt="" className="h-8 w-12 rounded object-cover" /> : null}
                  <p className="min-w-0 flex-1 truncate text-[11px] font-semibold">{item.media?.title ?? 'Untitled media'}</p>
                  <span className="text-[9px] opacity-50">{item.media?.provider}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )
    }

    if (type === 'TOP_SUPPORTER' || type === 'LEADERBOARD') {
      const supporters = data.topSupporters
      return (
        <div className="rounded-2xl border px-5 py-4 shadow-xl backdrop-blur-md" style={frameStyle}>
          <div className="mb-3 flex items-center gap-2">
            <Crown className="h-4 w-4" style={{ color: accent }} />
            <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>
              {type === 'LEADERBOARD' ? 'Supporter leaderboard' : 'Top supporters'}
            </p>
          </div>
          {!supporters.length ? (
            <p className="py-3 text-center text-[11px] opacity-60">No supporters yet.</p>
          ) : (
            <div className="space-y-1.5">
              {supporters.slice(0, type === 'TOP_SUPPORTER' ? 5 : 8).map((supporter) => (
                <div
                  key={`${supporter.rank}-${supporter.displayName}`}
                  className="flex items-center gap-3 rounded-lg px-2.5 py-2"
                  style={{ background: supporter.rank <= 3 ? `${accent}14` : 'transparent' }}
                >
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-extrabold"
                    style={supporter.rank === 1 ? { background: '#FFD166', color: '#1a1300' } : { background: `${accent}22`, color: accent }}
                  >
                    {supporter.rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-bold">{supporter.displayName}</p>
                    <p className="text-[9px] opacity-55">
                      {supporter.donationCount} donations{supporter.level ? ` · ${supporter.level.name}` : ''}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold" style={{ color: accent }}>{formatIdr(supporter.totalAmount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )
    }

    if (type === 'RECENT_DONOR') {
      const donations = recent.slice(0, 6)
      return (
        <div className="rounded-2xl border px-5 py-4 shadow-xl backdrop-blur-md" style={frameStyle}>
          <div className="mb-3 flex items-center gap-2">
            <Heart className="h-4 w-4" style={{ color: accent }} />
            <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>Recent donations</p>
          </div>
          {!donations.length ? (
            <p className="py-3 text-center text-[11px] opacity-60">No donations yet.</p>
          ) : (
            <div className="space-y-2">
              {donations.map((donation) => (
                <div key={donation.id} className="flex items-start gap-2.5">
                  <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5"><p className="truncate text-[11px] font-bold">{donation.donorName}</p>{Number(donation.amountIdr) >= 10000 && donation.donorSocials?.youtube ? <span className="rounded border border-white/15 px-1 text-[8px] text-white/70">YT</span> : null}{Number(donation.amountIdr) >= 10000 && donation.donorSocials?.tiktok ? <span className="rounded border border-white/15 px-1 text-[8px] text-white/70">TT</span> : null}</div>
                      <span className="shrink-0 text-[11px] font-bold" style={{ color: accent }}>{formatIdr(donation.amountIdr)}</span>
                    </div>
                    {donation.message ? <p className="line-clamp-1 text-[10px] italic opacity-60">“{donation.message}”</p> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )
    }

    if (type === 'ACHIEVEMENT') {
      const achievement = liveAchievement ?? data.achievements[0] ?? null
      return (
        <div className={cn('rounded-2xl border px-6 py-5 text-center shadow-2xl backdrop-blur-md', animationClass(config?.animation ?? 'slide-up'))} style={frameStyle}>
          {achievement ? (
            <div className="animate-fade-up">
              <span
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
                style={{ background: `${achievement.color || accent}22`, color: achievement.color || accent }}
              >
                <Trophy className="h-7 w-7" />
              </span>
              <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>Achievement unlocked</p>
              <p className="mt-1 text-xl font-extrabold">{achievement.name}</p>
              <p className="mt-1 text-[11px] opacity-75">{achievement.description}</p>
              <p className="mt-2 text-[11px] font-semibold" style={{ color: accent }}>{achievement.supporter}</p>
            </div>
          ) : (
            <div>
              <Sparkles className="mx-auto h-8 w-8 opacity-50" />
              <p className="mt-2 text-sm font-bold">Waiting for the next achievement</p>
              <p className="text-[11px] opacity-60">Supporter badges appear here when unlocked.</p>
            </div>
          )}
        </div>
      )
    }

    if (type === 'CHALLENGE') {
      const challenge = data.challenge
      return (
        <div className="rounded-2xl border px-6 py-5 shadow-xl backdrop-blur-md" style={frameStyle}>
          {challenge ? (
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4" style={{ color: accent }} />
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: accent }}>Community challenge</p>
                </div>
                <span className="text-[10px] opacity-60">{formatDate(challenge.endsAt)}</span>
              </div>
              <p className="mt-2 text-lg font-extrabold">{challenge.title}</p>
              {challenge.description ? <p className="mt-1 line-clamp-2 text-[11px] opacity-70">{challenge.description}</p> : null}
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${percent(challenge.currentAmount, challenge.targetAmount)}%`, background: accent }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="font-bold" style={{ color: accent }}>{formatIdr(challenge.currentAmount)}</span>
                <span className="opacity-60">of {formatIdr(challenge.targetAmount)}</span>
              </div>
              {challenge.rewardDescription ? (
                <p className="mt-2 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold" style={{ background: `${accent}14`, color: accent }}>
                  Reward: {challenge.rewardDescription}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="py-2 text-center">
              <Users className="mx-auto h-7 w-7 opacity-50" />
              <p className="mt-2 text-sm font-bold">No active challenge</p>
              <p className="text-[11px] opacity-60">Community challenges appear here when they start.</p>
            </div>
          )}
        </div>
      )
    }

    return <EmptyOverlay text="Unknown overlay type" />
  }, [data, config, accent, background, textColor, currentAlert, liveAchievement, recent])

  const alignment = config?.alignment === 'left' ? 'flex-start' : config?.alignment === 'right' ? 'flex-end' : 'center'

  if (isLoading) {
    return <div className="overlay-page fixed inset-0 flex items-center justify-center text-xs text-white/40">Loading overlay…</div>
  }

  if (error || !data) {
    return (
      <div className="overlay-page fixed inset-0 flex items-center justify-center p-6">
        <div className="max-w-sm rounded-2xl border border-coral/30 bg-[#111]/95 p-6 text-center text-[#F5F5F3] shadow-2xl">
          <p className="text-sm font-bold">This overlay is not valid</p>
          <p className="mt-1 text-[11px] text-[#8E8E8E]">The token may have been rotated or disabled. Generate a fresh URL from Overlay Studio.</p>
        </div>
      </div>
    )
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
      <p className="mt-1 text-[11px] text-[#8E8E8E]">Content appears here automatically once it is available.</p>
    </div>
  )
}
