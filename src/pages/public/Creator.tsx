import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  Film,
  Flag,
  Heart,
  Image as ImageIcon,
  Link2,
  ListMusic,
  Loader2,
  Play,
  Radio,
  Share2,
  ShieldCheck,
  Target,
  Trash2,
  Trophy,
  UploadCloud,
} from 'lucide-react'
import { PublicContainer } from '@/components/PublicLayout'
import { AmbientBackground } from '@/components/AmbientBackground'
import { Reveal } from '@/components/motion'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  EmptyState,
  Field,
  Input,
  Progress,
  Select,
  Skeleton,
  Textarea,
  buttonClasses,
} from '@/components/ui'
import { Modal } from '@/components/Modal'
import { api, errorMessage } from '@/lib/api'
import {
  IMAGE_UPLOAD_TYPES,
  VIDEO_UPLOAD_TYPES,
  formatBytes,
  kindForMime,
  uploadMediaFile,
  type UploadedMedia,
} from '@/lib/upload'
import type { Achievement, DonationSummary, Goal, PublicCreatorData, RateQuote } from '@/lib/types'
import { CURRENCIES, cn, formatDate, formatIdr, percent, timeAgo, type CurrencyCode } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth'
import { ProviderIcon } from '@/components/BrandIcons'

const CURRENCY_KEYS = Object.keys(CURRENCIES) as CurrencyCode[]
const PRESETS_IDR = [10000, 25000, 50000, 100000, 250000, 500000]
const PRESETS_FX = [2, 5, 10, 25, 50, 100]

type MediaMode = 'link' | 'image' | 'video'

type CreateDonationResponse = {
  reference: string
  amountIdr: number
  exchangeRate: number
  rateSource: string
  payment: { sandbox: boolean }
}

type UploadState = {
  status: 'idle' | 'uploading' | 'done' | 'error'
  progress: number
  file: File | null
  previewUrl: string | null
  result: UploadedMedia | null
  error: string | null
}

const IDLE_UPLOAD: UploadState = { status: 'idle', progress: 0, file: null, previewUrl: null, result: null, error: null }

export function CreatorPage() {
  const { username: rawUsername = '' } = useParams()
  const isHandle = rawUsername.startsWith('@')
  const username = rawUsername.replace(/^@/, '')
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewUrlRef = useRef<string | null>(null)
  const uploadAbortRef = useRef<AbortController | null>(null)
  const [dragActive, setDragActive] = useState(false)

  const { data, isLoading, error } = useQuery({
    queryKey: ['creator', username],
    queryFn: () => api.get<PublicCreatorData>(`/creators/${username}`),
    refetchInterval: 30_000,
  })
  const [amount, setAmount] = useState('50000')
  const [currency, setCurrency] = useState<CurrencyCode>('IDR')
  const { data: rateData } = useQuery({
    queryKey: ['rates'],
    queryFn: () => api.get<{ rates: RateQuote[]; note: string }>('/public/rates'),
    enabled: currency !== 'IDR',
    staleTime: 5 * 60_000,
  })
  const [donorName, setDonorName] = useState(user?.name ?? '')
  const [donorEmail, setDonorEmail] = useState(user?.email ?? '')
  const [isAnonymous, setIsAnonymous] = useState(false)
  const [message, setMessage] = useState('')
  const [goalId, setGoalId] = useState('')
  const [mediaMode, setMediaMode] = useState<MediaMode>('link')
  const [mediaOpen, setMediaOpen] = useState(false)
  const [mediaUrl, setMediaUrl] = useState('')
  const [mediaTitle, setMediaTitle] = useState('')
  const [mediaMessage, setMediaMessage] = useState('')
  const [addToPlaylist, setAddToPlaylist] = useState(true)
  const [upload, setUpload] = useState<UploadState>(IDLE_UPLOAD)
  const [pollOptionId, setPollOptionId] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState('')
  const [reportSending, setReportSending] = useState(false)

  const creator = data?.creator
  const settings = creator?.settings
  const goals = data?.goals ?? []
  const rates = rateData?.rates ?? []
  const poll = data?.poll ?? null
  const activeGoal = goals[0]

  const quote = useMemo(() => {
    if (currency === 'IDR') {
      return { rate: 1, source: 'IDR base currency', fetchedAt: new Date().toISOString(), fallback: false } as RateQuote
    }
    return rates.find((item) => item.currency === currency)
  }, [currency, rates])

  const amountNumber = Number(amount) || 0
  const amountIdr = quote ? Math.round(amountNumber * quote.rate) : 0
  const presets = currency === 'IDR'
    ? (Array.isArray(settings?.donationPresets) && settings.donationPresets.length > 0 ? settings.donationPresets : PRESETS_IDR)
    : PRESETS_FX
  const messageLimit = settings?.donationMessageLimit ?? 200
  const mediaMin = settings?.mediaMinDonation ?? 25000
  const maxUploadMb = settings?.mediaUploadMaxMb ?? 25

  const canImage = Boolean(settings?.imageUploadAllowed)
  const canVideo = Boolean(settings?.videoUploadAllowed)
  const canLink = Boolean(settings?.mediaLinkAllowed)
  const anyMedia = canImage || canVideo || canLink

  const availableModes = useMemo(() => {
    const modes: MediaMode[] = []
    if (canLink) modes.push('link')
    if (canImage) modes.push('image')
    if (canVideo) modes.push('video')
    return modes
  }, [canLink, canImage, canVideo])

  useEffect(() => {
    if (!goalId && goals.length) setGoalId(goals[0].id)
  }, [goals, goalId])

  useEffect(() => {
    if (availableModes.length && !availableModes.includes(mediaMode)) setMediaMode(availableModes[0])
  }, [availableModes, mediaMode])

  useEffect(() => {
    if (!user) return
    setDonorName((current) => current || user.name)
    setDonorEmail((current) => current || user.email)
  }, [user])

  const clearUpload = useCallback(() => {
    uploadAbortRef.current?.abort()
    uploadAbortRef.current = null
    setUpload((previous) => {
      if (previous.previewUrl) URL.revokeObjectURL(previous.previewUrl)
      return IDLE_UPLOAD
    })
    previewUrlRef.current = null
    if (fileInputRef.current) fileInputRef.current.value = ''
  }, [])

  const handleFile = useCallback(
    async (file: File) => {
      if (!settings) return
      const kind = kindForMime(file.type)
      if (!kind) {
        toast.error('Choose a JPG, PNG, WEBP, MP4, WEBM, MP3, WAV, OGG, or M4A file.')
        return
      }
      if (kind === 'IMAGE' && !settings.imageUploadAllowed) {
        toast.error('This creator does not accept image attachments.')
        return
      }
      if (kind === 'VIDEO' && !settings.videoUploadAllowed) {
        toast.error('This creator does not accept video attachments.')
        return
      }
      if (kind === 'AUDIO' && !settings.mediaUploadAllowed) {
        toast.error('This creator does not accept audio attachments.')
        return
      }
      const limitMb = Math.max(1, settings.mediaUploadMaxMb || 25)
      if (file.size > limitMb * 1024 * 1024) {
        toast.error(`That file is ${formatBytes(file.size)}. The limit here is ${limitMb} MB.`)
        return
      }
      uploadAbortRef.current?.abort()
      const controller = new AbortController()
      uploadAbortRef.current = controller
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
      const previewUrl = URL.createObjectURL(file)
      previewUrlRef.current = previewUrl
      setUpload({ status: 'uploading', progress: 0, file, previewUrl, result: null, error: null })
      try {
        const result = await uploadMediaFile(
          file,
          username,
          (percent) =>
            setUpload((previous) => (previous.status === 'uploading' ? { ...previous, progress: percent } : previous)),
          controller.signal,
        )
        if (controller.signal.aborted) return
        setUpload({ status: 'done', progress: 100, file, previewUrl, result, error: null })
      } catch (caught) {
        if (controller.signal.aborted) return
        setUpload({
          status: 'error',
          progress: 0,
          file,
          previewUrl,
          result: null,
          error: caught instanceof Error ? caught.message : 'Upload failed.',
        })
      } finally {
        if (uploadAbortRef.current === controller) uploadAbortRef.current = null
      }
    },
    [settings, username],
  )

  useEffect(
    () => () => {
      uploadAbortRef.current?.abort()
      uploadAbortRef.current = null
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    },
    [],
  )

  const mediaSelected = mediaOpen && anyMedia
  const requiresUpload = mediaSelected && mediaMode !== 'link'
  const uploadedResult = upload.status === 'done' ? upload.result : null

  const validate = () => {
    if (!creator || !settings) return 'The creator page is still loading.'
    if (!quote) return 'That exchange rate is not available yet. Choose IDR or wait a moment.'
    if (amountNumber <= 0) return 'Enter an amount greater than 0.'
    if (amountIdr < settings.donationMin) return `The minimum donation is ${formatIdr(settings.donationMin)}.`
    if (amountIdr > settings.donationMax) return `The maximum donation is ${formatIdr(settings.donationMax)}.`
    if (donorName.trim().length < 2) return 'Enter a display name with at least 2 characters.'
    if (donorEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donorEmail)) return 'Enter a valid email address or leave it blank.'
    if (message.length > messageLimit) return `Keep your message under ${messageLimit} characters.`
    if (isAnonymous && !settings.anonymousAllowed) return 'This creator has turned off anonymous donations.'
    if (mediaSelected) {
      if (amountIdr < mediaMin) return `Media attachments need a donation of at least ${formatIdr(mediaMin)}.`
      if (mediaMode === 'link') {
        if (!mediaUrl.trim()) return 'Paste a YouTube, Shorts, TikTok, or Spotify link.'
        if (!/^https?:\/\/.+/.test(mediaUrl.trim())) return 'The media link must start with http:// or https://.'
      } else {
        if (upload.status === 'uploading') return 'Wait for the upload to finish before continuing.'
        if (!uploadedResult) return upload.status === 'error' ? 'The upload failed. Remove the file and try again.' : 'Choose a file to upload or switch to a link.'
        if (uploadedResult.kind !== (mediaMode === 'image' ? 'IMAGE' : 'VIDEO')) return 'The uploaded file does not match the selected media type.'
      }
    }
    if (pollOptionId && poll && amountIdr < poll.minDonation) return `Voting in this poll requires a donation of at least ${formatIdr(poll.minDonation)}.`
    if (!accepted) return 'Please agree to the terms before continuing.'
    return null
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setFormError(null)
    const validation = validate()
    if (validation) {
      setFormError(validation)
      document.getElementById('donation-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setSubmitting(true)
    try {
      const response = await api.post<CreateDonationResponse>(`/creators/${username}/donations`, {
        donorName: isAnonymous ? 'Anonymous' : donorName.trim(),
        donorEmail: donorEmail.trim() || undefined,
        isAnonymous,
        amount: amountNumber,
        currency,
        message: message.trim(),
        goalId: goalId || undefined,
        mediaUrl: mediaSelected && mediaMode === 'link' ? mediaUrl.trim() : undefined,
        mediaUpload:
          mediaSelected && mediaMode !== 'link' && uploadedResult
            ? {
                url: uploadedResult.url,
                kind: uploadedResult.kind,
                title: mediaTitle.trim() || undefined,
                publicId: uploadedResult.publicId,
                thumbnailUrl: uploadedResult.thumbnailUrl || undefined,
                mimeType: uploadedResult.mimeType,
                sizeBytes: uploadedResult.sizeBytes,
              }
            : undefined,
        mediaMessage: mediaSelected ? mediaMessage.trim() || undefined : undefined,
        addToPlaylist: mediaSelected ? addToPlaylist : false,
        pollId: pollOptionId && poll ? poll.id : undefined,
        pollOptionId: pollOptionId || undefined,
        acceptTerms: true,
      })
      toast.success('Donation created. Complete the QRIS payment to continue.')
      navigate(`/pay/${response.reference}`)
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSubmitting(false)
    }
  }

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success('Page link copied.')
    } catch {
      toast.error('Could not copy the link.')
    }
  }

  const submitReport = async () => {
    if (reportReason.trim().length < 5) {
      toast.error('Tell us briefly what is wrong.')
      return
    }
    setReportSending(true)
    try {
      await api.post(`/public/creators/${username}/report`, { reason: reportReason.trim() })
      toast.success('Report sent. Our team will review this page.')
      setReportOpen(false)
      setReportReason('')
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setReportSending(false)
    }
  }

  if (isLoading) return <CreatorSkeleton />

  if (error || !data || !creator || !settings) {
    return (
      <PublicContainer className="py-24">
        <EmptyState
          icon={<Radio className="h-5 w-5" />}
          title="This creator page is unavailable"
          description="The page may be paused or the username does not exist."
          action={
            <Link to="/explore" className={buttonClasses('primary', 'sm')}>
              Explore creators
            </Link>
          }
        />
      </PublicContainer>
    )
  }

  const stats = data.stats
  const achievementList: Achievement[] = data.achievements
  const challenge = data.challenge
  const social = (creator.socialLinks ?? {}) as Record<string, string>
  const socialLinks = [
    social.youtube ? { href: social.youtube, label: 'YouTube' } : null,
    social.tiktok ? { href: social.tiktok, label: 'TikTok' } : null,
    social.instagram ? { href: social.instagram, label: 'Instagram' } : null,
    social.x ? { href: social.x, label: 'X' } : null,
    social.discord ? { href: social.discord, label: 'Discord' } : null,
    social.website ? { href: social.website, label: 'Website' } : null,
  ].filter(Boolean) as Array<{ href: string; label: string }>

  const mediaPreviewReady = mediaMode !== 'link' && upload.previewUrl

  return (
    <div className="pb-24">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <AmbientBackground intensity={0.95} light={1.05} fadeBottom={false} />
        <div className="relative h-36 sm:h-52">
          {creator.bannerUrl ? (
            <img src={creator.bannerUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover opacity-40 grayscale" />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0B] via-[#0B0B0B]/35 to-transparent" />
          <div className="absolute inset-0 line-grid opacity-50" />
        </div>
        <PublicContainer className="relative -mt-14 pb-8 sm:-mt-16">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-end gap-4">
              <Avatar
                src={creator.avatarUrl}
                name={creator.displayName}
                size={96}
                className="border-4 border-[#0B0B0B] shadow-card"
              />
              <div className="min-w-0 pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-[32px]">
                    {creator.displayName}
                  </h1>
                  {creator.isVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.14] bg-white/[0.06] px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.14em] text-ink">
                      <BadgeCheck className="h-3 w-3" />
                      Verified
                    </span>
                  ) : null}
                  <Badge tone="success">
                    <span className="h-1 w-1 rounded-full bg-mint" />
                    Accepting support
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted">
                  @{creator.username}
                  <span className="mx-1.5 text-white/20">/</span>
                  {creator.category ?? 'Creator'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {socialLinks.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-white/[0.18] hover:text-ink"
                >
                  {item.label}
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              ))}
              <button
                type="button"
                onClick={share}
                className={buttonClasses('secondary', 'sm')}
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted transition-colors hover:bg-white/[0.04] hover:text-ink"
              >
                <Flag className="h-3.5 w-3.5" />
                Report
              </button>
            </div>
          </div>

          {creator.bio ? (
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-ink/75">{creator.bio}</p>
          ) : null}

          <div className="mt-7 grid max-w-2xl grid-cols-3 gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.05]">
            {[
              { label: 'Total raised', value: formatIdr(stats.totalRaised) },
              { label: 'Supporters', value: stats.supporterCount.toLocaleString('en-US') },
              { label: 'Donations', value: stats.donationCount.toLocaleString('en-US') },
            ].map((stat) => (
              <div key={stat.label} className="bg-[#0E0E0E]/90 px-4 py-3.5 backdrop-blur">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{stat.label}</p>
                <p className="mt-1 font-display text-base font-bold tracking-tight text-ink sm:text-lg">{stat.value}</p>
              </div>
            ))}
          </div>
        </PublicContainer>
      </section>

      <PublicContainer className="mt-10 grid gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
        {/* Donation form */}
        <Reveal>
          <form id="donation-form" onSubmit={submit} className="surface overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-5 sm:px-7">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-muted">Support {creator.displayName}</p>
                <h2 className="mt-1 font-display text-xl font-bold tracking-[-0.025em] text-ink">Make a donation</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-muted">
                <ShieldCheck className="h-3 w-3 text-mint" />
                QRIS · Settles in IDR
              </span>
            </div>

            <div className="space-y-6 px-5 py-6 sm:px-7">
              {formError ? <Alert tone="danger">{formError}</Alert> : null}

              {/* Amount */}
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="donation-amount" className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">
                    Amount
                  </label>
                  <div className="w-[104px]">
                    <Select
                      value={currency}
                      onChange={(event) => setCurrency(event.target.value as CurrencyCode)}
                      className="h-9 px-3 py-1.5 text-[13px]"
                      aria-label="Display currency"
                    >
                      {CURRENCY_KEYS.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="flex h-14 w-full items-center rounded-xl border border-white/[0.1] bg-[#0D0D0D] transition-colors focus-within:border-white/[0.34] focus-within:ring-2 focus-within:ring-white/[0.1]">
                  <span className="flex h-full w-16 shrink-0 items-center justify-center border-r border-white/[0.08] font-display text-sm font-semibold text-muted">
                    {currency}
                  </span>
                  <input
                    id="donation-amount"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ''))}
                    inputMode="decimal"
                    className="h-full min-w-0 flex-1 bg-transparent px-4 font-display text-xl font-bold tracking-tight text-ink outline-none placeholder:text-muted/55"
                    aria-label="Donation amount"
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {presets.map((preset) => {
                    const active = Number(amount) === preset
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmount(String(preset))}
                        className={cn(
                          'rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-all duration-200',
                          active
                            ? 'border-white/70 bg-[#F4F4F2] text-[#0B0B0B]'
                            : 'border-white/[0.08] bg-white/[0.025] text-muted hover:border-white/[0.2] hover:text-ink',
                        )}
                      >
                        {currency === 'IDR' ? formatIdr(preset) : `${currency} ${preset}`}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-3 text-xs text-muted">
                  {currency === 'IDR' ? (
                    <>Minimum {formatIdr(settings.donationMin)} · Maximum {formatIdr(settings.donationMax)}</>
                  ) : quote ? (
                    <>
                      ≈ <span className="font-semibold text-ink/85">{formatIdr(amountIdr)}</span> at 1 {currency} ={' '}
                      {formatIdr(quote.rate)}. QRIS charges in IDR; the estimate is stored with your donation.
                    </>
                  ) : (
                    'Loading the exchange rate…'
                  )}
                </p>
              </div>

              {/* Supporter details */}
              {user ? (
                <div className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3">
                  <Avatar src={user.avatarUrl} name={user.name} size={32} />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink">
                      Donating as {user.name}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      Your donation stays linked to your account. You can edit the display name below or donate anonymously.
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-muted">
                  Donating as a guest.{' '}
                  <Link
                    to="/login"
                    state={{ from: location.pathname }}
                    className="font-semibold text-ink underline underline-offset-2"
                  >
                    Sign in
                  </Link>{' '}
                  to link this donation to your account.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Display name" required>
                  <Input
                    value={isAnonymous ? 'Anonymous' : donorName}
                    onChange={(event) => setDonorName(event.target.value)}
                    disabled={isAnonymous}
                    required
                    maxLength={120}
                    placeholder="Your name"
                  />
                </Field>
                <Field label="Email (optional)" hint="Only used for your receipt.">
                  <Input
                    type="email"
                    value={donorEmail}
                    onChange={(event) => setDonorEmail(event.target.value)}
                    placeholder="you@email.com"
                    autoComplete="email"
                  />
                </Field>
              </div>

              {settings.anonymousAllowed ? (
                <Checkbox
                  checked={isAnonymous}
                  onChange={setIsAnonymous}
                  label="Donate anonymously"
                  description="Your name will be hidden from the creator page."
                />
              ) : null}

              <Field
                label="Message (optional)"
                hint={`${message.length}/${messageLimit}`}
              >
                <Textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value.slice(0, messageLimit))}
                  placeholder="Say something to the creator…"
                  className="min-h-[84px]"
                />
              </Field>

              {goals.length > 0 ? (
                <Field label="Support a goal" hint="Your donation counts toward the selected goal.">
                  <Select value={goalId} onChange={(event) => setGoalId(event.target.value)}>
                    {goals.map((goal) => (
                      <option key={goal.id} value={goal.id}>
                        {goal.title}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}

              {/* Media attachment */}
              {anyMedia ? (
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                        <ListMusic className="h-4 w-4 text-muted" />
                        Attach something for the stream
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        Share a link or upload an image or short video. Minimum donation {formatIdr(mediaMin)}. The creator
                        reviews every attachment before it goes live.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMediaOpen((value) => !value)
                        if (mediaOpen) clearUpload()
                      }}
                      className={cn(
                        'shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.08em] transition-colors',
                        mediaOpen
                          ? 'border-white/[0.16] bg-[#F4F4F2] text-[#0B0B0B]'
                          : 'border-white/[0.1] text-muted hover:text-ink',
                      )}
                      aria-expanded={mediaOpen}
                    >
                      {mediaOpen ? 'Remove' : 'Add'}
                    </button>
                  </div>

                  {mediaSelected ? (
                    <div className="mt-4 space-y-4">
                      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.06] bg-black/20 p-1">
                        {availableModes.map((mode) => {
                          const labels: Record<MediaMode, string> = { link: 'Media link', image: 'Image', video: 'Video' }
                          const active = mediaMode === mode
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => {
                                setMediaMode(mode)
                                clearUpload()
                              }}
                              className={cn(
                                'flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-all',
                                active ? 'bg-[#F4F4F2] text-[#0B0B0B]' : 'text-muted hover:text-ink',
                              )}
                            >
                              {mode === 'link' ? <Link2 className="h-3 w-3" /> : mode === 'image' ? <ImageIcon className="h-3 w-3" /> : <Film className="h-3 w-3" />}
                              {labels[mode]}
                            </button>
                          )
                        })}
                      </div>

                      {mediaMode === 'link' ? (
                        <Field
                          label="Media link"
                          hint={`Paste YouTube, TikTok, or Spotify song/playlist link.${((creator.settings as any).musicMinDonation ?? 0) > 0 ? ` Min song request: Rp${Number((creator.settings as any).musicMinDonation ?? 0).toLocaleString('id-ID')}.` : ''}`}
                        >
                          <div className="mb-2 flex items-center gap-2 text-muted">
                            <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-xs"><ProviderIcon provider="YOUTUBE" className="h-3 w-3" />YouTube</span>
                            <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-xs"><ProviderIcon provider="TIKTOK" className="h-3 w-3" />TikTok</span>
                            <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-xs"><ProviderIcon provider="SPOTIFY" className="h-3 w-3" />Spotify</span>
                          </div>
                          <Input
                            value={mediaUrl}
                            onChange={(event) => setMediaUrl(event.target.value)}
                            placeholder="https://youtu.be/… or https://www.tiktok.com/@…/video/…"
                          />
                        </Field>
                      ) : (
                        <div>
                          <input
                            ref={fileInputRef}
                            type="file"
                            className="sr-only"
                            accept={(mediaMode === 'image' ? IMAGE_UPLOAD_TYPES : VIDEO_UPLOAD_TYPES).join(',')}
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              if (file) void handleFile(file)
                            }}
                          />
                          {upload.file && mediaPreviewReady ? (
                            <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D0D0D]">
                              <div className="relative flex max-h-64 items-center justify-center bg-black/40">
                                {upload.result?.kind === 'IMAGE' || mediaMode === 'image' ? (
                                  <img src={upload.previewUrl ?? undefined} alt="Attachment preview" decoding="async" className="max-h-64 w-full object-contain" />
                                ) : (
                                  <video src={upload.previewUrl ?? undefined} controls playsInline className="max-h-64 w-full" />
                                )}
                                {upload.status === 'uploading' ? (
                                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/65 backdrop-blur-sm">
                                    <Loader2 className="h-6 w-6 animate-spin text-ink" />
                                    <div className="w-44">
                                      <Progress value={upload.progress} size="sm" />
                                    </div>
                                    <p className="font-mono text-xs text-muted">Uploading {upload.progress}%</p>
                                  </div>
                                ) : null}
                              </div>
                              <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-3.5 py-2.5">
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-ink">{upload.file.name}</p>
                                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                                    {formatBytes(upload.file.size)}
                                    {upload.status === 'done' ? (
                                      <span className="inline-flex items-center gap-1 text-mint">
                                        <CheckCircle2 className="h-3 w-3" /> Uploaded
                                      </span>
                                    ) : upload.status === 'error' ? (
                                      <span className="text-coral">Upload failed</span>
                                    ) : null}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={clearUpload}
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] px-2 py-1 text-xs font-semibold text-muted hover:text-ink"
                                  disabled={upload.status === 'uploading'}
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Remove
                                </button>
                              </div>
                              {upload.error ? (
                                <p className="border-t border-coral/20 bg-coral/[0.06] px-3.5 py-2 text-xs text-[#F2BAB3]">{upload.error}</p>
                              ) : null}
                            </div>
                          ) : (
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={() => fileInputRef.current?.click()}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault()
                                  fileInputRef.current?.click()
                                }
                              }}
                              onDragOver={(event) => {
                                event.preventDefault()
                                setDragActive(true)
                              }}
                              onDragLeave={() => setDragActive(false)}
                              onDrop={(event) => {
                                event.preventDefault()
                                setDragActive(false)
                                const file = event.dataTransfer.files?.[0]
                                if (file) void handleFile(file)
                              }}
                              className={cn(
                                'flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-8 text-center transition-all duration-200',
                                dragActive
                                  ? 'border-white/50 bg-white/[0.06]'
                                  : 'border-white/[0.14] bg-black/20 hover:border-white/[0.28] hover:bg-white/[0.03]',
                              )}
                            >
                              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-ink">
                                <UploadCloud className="h-4 w-4" />
                              </span>
                              <p className="mt-3 text-[13px] font-semibold text-ink">
                                {dragActive ? 'Drop to upload' : `Drop ${mediaMode === 'image' ? 'an image' : 'a video'} here, or browse`}
                              </p>
                              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-muted">
                                {mediaMode === 'image'
                                  ? 'JPG, PNG, or WEBP'
                                  : 'MP4 or WEBM'}{' '}
                                up to {maxUploadMb} MB. Files are checked on the server before they are stored.
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Title (optional)">
                          <Input
                            value={mediaTitle}
                            onChange={(event) => setMediaTitle(event.target.value.slice(0, 120))}
                            placeholder={mediaMode === 'link' ? 'Taken from the link' : 'Short attachment title'}
                          />
                        </Field>
                        <Field label="Note for the creator (optional)">
                          <Input
                            value={mediaMessage}
                            onChange={(event) => setMediaMessage(event.target.value.slice(0, 200))}
                            placeholder="Why should this play?"
                          />
                        </Field>
                      </div>
                      <Checkbox
                        checked={addToPlaylist}
                        onChange={setAddToPlaylist}
                        label="Add to the media queue if approved"
                        description="Once the creator approves it, the item can be played from the smart queue and OBS overlay."
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Poll */}
              {poll ? (
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <p className="text-[13px] font-semibold text-ink">{poll.question}</p>
                  <p className="mt-1 text-xs text-muted">
                    Vote with a donation of at least {formatIdr(poll.minDonation)}.{' '}
                    {poll.endsAt ? `Ends ${formatDate(poll.endsAt)}.` : ''}
                  </p>
                  <div className="mt-3 space-y-1.5">
                    {poll.options.map((option) => {
                      const selected = pollOptionId === option.id
                      const share = poll.totalVotes > 0 ? Math.round((option.votes / poll.totalVotes) * 100) : 0
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setPollOptionId(selected ? '' : option.id)}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors',
                            selected
                              ? 'border-white/60 bg-white/[0.08] text-ink'
                              : 'border-white/[0.07] text-muted hover:border-white/[0.18] hover:text-ink',
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className={cn(
                                'flex h-4 w-4 items-center justify-center rounded-full border',
                                selected ? 'border-[#F4F4F2] bg-[#F4F4F2] text-[#0B0B0B]' : 'border-white/25',
                              )}
                            >
                              {selected ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                            </span>
                            {option.label}
                          </span>
                          <span className="font-mono text-xs text-muted">{share}%</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : null}

              <Checkbox
                checked={accepted}
                onChange={setAccepted}
                label={
                  <>
                    I agree to the{' '}
                    <Link to="/legal/terms" className="font-semibold text-ink underline underline-offset-2">
                      Terms
                    </Link>{' '}
                    and{' '}
                    <Link to="/legal/refund" className="font-semibold text-ink underline underline-offset-2">
                      Refund Policy
                    </Link>
                  </>
                }
                description="Donations are voluntary and non-refundable once the QRIS payment settles."
              />

              <Button type="submit" size="lg" className="w-full" loading={submitting} rightIcon={<ArrowRight className="h-4 w-4" />}>
                Continue to QRIS payment
              </Button>
              <p className="text-center text-xs leading-relaxed text-muted">
                {amountIdr > 0 ? (
                  <>
                    You will be charged <span className="font-semibold text-ink">{formatIdr(amountIdr)}</span> via QRIS.
                  </>
                ) : (
                  'Enter an amount to see the QRIS total.'
                )}{' '}
                {user
                  ? 'Payment is confirmed through a signed webhook, not by closing this page.'
                  : 'No account needed. Payment is confirmed through a signed webhook, not by closing this page.'}
              </p>
            </div>
          </form>
        </Reveal>

        {/* Sidebar */}
        <div className="space-y-5">
          {activeGoal ? (
            <Reveal delay={0.05}>
              <Card>
                <CardHeader>
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-muted">
                      <Target className="h-3.5 w-3.5" />
                      Active goal
                    </p>
                    <CardTitle className="mt-2 text-lg">{activeGoal.title}</CardTitle>
                  </div>
                  <span className="font-mono text-sm font-semibold text-ink">{percent(activeGoal.currentAmount, activeGoal.targetAmount)}%</span>
                </CardHeader>
                <CardContent className="pt-4">
                  {activeGoal.description ? (
                    <p className="mb-4 text-[13px] leading-relaxed text-muted">{activeGoal.description}</p>
                  ) : null}
                  <Progress value={percent(activeGoal.currentAmount, activeGoal.targetAmount)} size="lg" />
                  <div className="mt-3 flex items-baseline justify-between gap-3">
                    <p className="font-display text-2xl font-bold tracking-tight text-ink">{formatIdr(activeGoal.currentAmount)}</p>
                    <p className="text-xs text-muted">of {formatIdr(activeGoal.targetAmount)}</p>
                  </div>
                  {activeGoal.milestones?.length ? (
                    <ul className="mt-5 space-y-2.5 border-t border-white/[0.06] pt-4">
                      {activeGoal.milestones.map((milestone) => (
                        <li key={milestone.id} className="flex items-start gap-2.5">
                          <span
                            className={cn(
                              'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                              milestone.isReached
                                ? 'border-[#F4F4F2] bg-[#F4F4F2] text-[#0B0B0B]'
                                : 'border-white/[0.18] text-transparent',
                            )}
                          >
                            <Check className="h-2.5 w-2.5" strokeWidth={3} />
                          </span>
                          <div className="min-w-0">
                            <p className={cn('text-xs font-medium', milestone.isReached ? 'text-ink' : 'text-muted')}>
                              <span className="mr-1.5 font-mono text-xs text-muted">{milestone.percentage}%</span>
                              {milestone.title}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </CardContent>
              </Card>
            </Reveal>
          ) : null}

          {challenge ? (
            <Reveal delay={0.08}>
              <Card>
                <CardContent>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Community challenge</p>
                  <h3 className="mt-2 font-display text-base font-bold tracking-tight text-ink">{challenge.title}</h3>
                  {challenge.description ? <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{challenge.description}</p> : null}
                  <Progress className="mt-4" value={percent(challenge.currentAmount, challenge.targetAmount)} />
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span className="font-mono text-ink">{formatIdr(challenge.currentAmount)}</span>
                    <span className="text-muted">of {formatIdr(challenge.targetAmount)}</span>
                  </div>
                  {challenge.rewardDescription ? (
                    <p className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-xs text-muted">
                      Reward: {challenge.rewardDescription}
                    </p>
                  ) : null}
                  <p className="mt-3 text-xs text-muted">
                    {new Date(challenge.endsAt).getTime() > Date.now()
                      ? `Ends ${timeAgo(challenge.endsAt)}`
                      : `Ended ${timeAgo(challenge.endsAt)}`}
                  </p>
                </CardContent>
              </Card>
            </Reveal>
          ) : null}

          {/* Recent supporters */}
          <Reveal delay={0.1}>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Recent supporters</CardTitle>
                <span className="text-xs text-muted">{data.recentDonations.length} shown</span>
              </CardHeader>
              <CardContent className="pt-3">
                {data.recentDonations.length ? (
                  <ul className="space-y-2">
                    {data.recentDonations.map((donation: DonationSummary) => (
                      <li
                        key={donation.id}
                        className="rounded-xl border border-white/[0.05] bg-white/[0.02] px-3.5 py-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar name={donation.donorName} size={26} />
                            <p className="truncate text-[13px] font-semibold text-ink">
                              {donation.donorName}
                              {donation.supporterLevel ? (
                                <span className="ml-2 text-xs font-normal text-muted">{donation.supporterLevel}</span>
                              ) : null}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-medium text-ink/85">{formatIdr(donation.amountIdr)}</span>
                        </div>
                        {donation.message ? (
                          <p className="mt-2 pl-[36px] text-[13px] leading-relaxed text-muted">“{donation.message}”</p>
                        ) : null}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-[36px] text-xs uppercase tracking-[0.12em] text-muted/80">
                          <span>{timeAgo(donation.paidAt ?? donation.createdAt)}</span>
                          {donation.media ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] px-1.5 py-0.5">
                              {donation.media.kind === 'IMAGE' ? <ImageIcon className="h-3 w-3" /> : donation.media.kind === 'VIDEO' ? <Play className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
                              {donation.media.status.toLowerCase()}
                            </span>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="No supporters yet" description="Be the first to back this creator." className="py-8" />
                )}
              </CardContent>
            </Card>
          </Reveal>

          {/* Top supporters */}
          {data.topSupporters.length ? (
            <Reveal delay={0.12}>
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Top supporters</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 pt-3">
                  {data.topSupporters.slice(0, 5).map((supporter, index) => (
                    <div key={supporter.id ?? index} className="flex items-center gap-3">
                      <span className="w-4 font-mono text-xs text-muted">{String(index + 1).padStart(2, '0')}</span>
                      <Avatar name={supporter.displayName} size={28} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink">{supporter.displayName}</p>
                      </div>
                      <span className="font-mono text-xs text-muted">{formatIdr(supporter.totalAmount)}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </Reveal>
          ) : null}

          {/* Achievements */}
          {achievementList.length ? (
            <Reveal delay={0.14}>
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Community achievements</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2.5 pt-3 sm:grid-cols-2">
                  {achievementList.slice(0, 6).map((achievement) => {
                    const accentColor = /^#[0-9a-f]{3,8}$/i.test(achievement.color) ? achievement.color : undefined
                    return (
                      <div key={achievement.id} className="group relative overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 transition-colors hover:border-white/[0.12]">
                        <div className="flex items-start gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.1] bg-white/[0.04] text-ink">
                            {achievement.imageUrl ? (
                              <img src={achievement.imageUrl} alt={achievement.name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                            ) : (
                              <Trophy className="h-4 w-4" style={accentColor ? { color: accentColor } : undefined} />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-ink">{achievement.name}</p>
                            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{achievement.description}</p>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>
            </Reveal>
          ) : null}
        </div>
      </PublicContainer>

      <Modal
        open={reportOpen}
        onOpenChange={setReportOpen}
        title={`Report @${creator.username}`}
        description="Tell us what looks wrong. Reports are reviewed privately by the DONET team."
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" loading={reportSending} onClick={() => void submitReport()}>
              Send report
            </Button>
          </>
        }
      >
        <Textarea
          value={reportReason}
          onChange={(event) => setReportReason(event.target.value.slice(0, 500))}
          placeholder="Describe the issue…"
          className="min-h-[110px]"
        />
      </Modal>
    </div>
  )
}

function CreatorSkeleton() {
  return (
    <div className="pb-24">
      <div className="h-44 border-b border-white/[0.06] bg-white/[0.02] sm:h-56" />
      <PublicContainer className="-mt-14 grid gap-8 lg:grid-cols-[1.08fr_0.92fr]">
        <div>
          <div className="flex items-end gap-4">
            <Skeleton className="h-24 w-24 rounded-full" />
            <div className="space-y-2 pb-2">
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <Skeleton className="mt-8 h-[560px] w-full rounded-2xl" />
        </div>
        <div className="mt-20 space-y-4">
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </PublicContainer>
    </div>
  )
}
