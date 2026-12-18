import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clapperboard,
  ExternalLink,
  Film,
  ListMusic,
  Play,
  RotateCcw,
  Search,
  Settings2,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Pagination,
  Segmented,
  Skeleton,
  StatusBadge,
  Textarea,
} from '@/components/ui'
import { api, errorMessage, qs } from '@/lib/api'
import type { MediaRequestItem } from '@/lib/types'
import { ProviderIcon } from '@/components/BrandIcons'
import { cn, formatIdr, formatNumber, timeAgo } from '@/lib/utils'

type QueueMediaKind = 'LINK' | 'IMAGE' | 'VIDEO'

type QueueMedia = {
  id: string
  provider: string
  url: string
  videoId: string | null
  title: string | null
  thumbnailUrl: string | null
  durationSec: number | null
  message: string | null
  priority: number
  embedUrl: string
  kind?: QueueMediaKind
  mimeType?: string | null
  isSuspicious?: boolean
  suspicionReason?: string | null
}

type QueueItem = {
  id: string
  status: string
  position: number
  media: QueueMedia
}

type HistoryItem = {
  id: string
  playedAt: string
  completed: boolean
  media: { title: string | null; provider: string; thumbnailUrl: string | null; videoId: string | null }
}

type MediaResponse = {
  requests: MediaRequestItem[]
  queue: { playing: QueueItem | null; upcoming: QueueItem[] }
  counts: Record<string, number>
  history: HistoryItem[]
  pagination: { page: number; pageSize: number; total: number; pages: number }
  settings: {
    mediaMinDonation: number
    mediaMaxDurationSec: number
    mediaAutoApprove: boolean
    enabledProviders: string[]
  } | null
}

const statusTabs = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PLAYED', label: 'Played' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'ALL', label: 'All' },
]

const kindLabels: Record<string, string> = { IMAGE: 'Image', VIDEO: 'Video', LINK: 'Link' }

function mediaKindLabel(kind?: string | null, provider?: string | null) {
  if (kind && kindLabels[kind]) return kindLabels[kind]
  if (provider === 'UPLOAD') return 'Upload'
  return provider ?? 'Link'
}

function mediaPreview(media: QueueMedia) {
  const kind = media.kind ?? (media.provider === 'YOUTUBE' || media.provider === 'TIKTOK' ? 'LINK' : 'LINK')
  if (kind === 'IMAGE') {
    return <img src={media.url} alt={media.title ?? 'Shared image'} className="h-full w-full object-contain" />
  }
  if (kind === 'VIDEO') {
    return <video key={media.url} src={media.url} className="h-full w-full object-contain" controls autoPlay muted loop playsInline />
  }
  if (media.provider === 'YOUTUBE' || media.provider === 'TIKTOK') {
    return (
      <iframe
        src={media.embedUrl}
        title={media.title ?? 'Media preview'}
        className="h-full w-full"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    )
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-muted">
      <Film className="h-8 w-8" />
      <p className="text-[11px]">Inline preview is not available for this media. Open the source in a new tab.</p>
    </div>
  )
}

export function MediaPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('PENDING')
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [rejectTarget, setRejectTarget] = useState<MediaRequestItem | null>(null)
  const [reason, setReason] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<MediaRequestItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [preview, setPreview] = useState<QueueItem | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['media', status, page],
    queryFn: () => api.get<MediaResponse>(`/creator/media${qs({ status, page, pageSize: 12 })}`),
    refetchInterval: 20_000,
  })

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['media'] })
    await queryClient.invalidateQueries({ queryKey: ['playlist'] })
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const act = async (id: string, action: () => Promise<unknown>, success: string) => {
    setBusyId(id)
    try {
      await action()
      toast.success(success)
      await refresh()
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setBusyId(null)
    }
  }

  const approve = (request: MediaRequestItem) =>
    act(request.id, () => api.patch(`/creator/media/${request.id}/approve`), 'Media approved and added to the queue.')
  const reject = async () => {
    if (!rejectTarget) return
    if (!reason.trim()) {
      toast.error('A rejection reason is required.')
      return
    }
    setRejecting(true)
    try {
      await api.patch(`/creator/media/${rejectTarget.id}/reject`, { reason: reason.trim() })
      toast.success('Media rejected. The supporter will be notified.')
      setRejectTarget(null)
      setReason('')
      await refresh()
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setRejecting(false)
    }
  }

  const remove = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/creator/media/${deleteTarget.id}`)
      toast.success('Media request deleted.')
      setDeleteTarget(null)
      await refresh()
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setDeleting(false)
    }
  }

  const queueAction = (item: QueueItem, action: 'play' | 'pause' | 'resume' | 'skip' | 'complete' | 'replay' | 'delete', success: string) => {
    const method = action === 'delete' ? 'delete' : action === 'play' ? 'post' : 'patch'
    const path = action === 'delete' ? `/creator/media/queue/${item.id}` : `/creator/media/queue/${item.id}/${action}`
    return act(item.id, () => (method === 'delete' ? api.delete(path) : method === 'post' ? api.post(path) : api.patch(path)), success)
  }

  const move = async (item: QueueItem, direction: -1 | 1) => {
    const upcoming = data?.queue.upcoming ?? []
    const index = upcoming.findIndex((entry) => entry.id === item.id)
    const target = index + direction
    if (index < 0 || target < 0 || target >= upcoming.length) return
    const reordered = [...upcoming]
    const [moved] = reordered.splice(index, 1)
    reordered.splice(target, 0, moved)
    await act(item.id, () => api.post('/creator/media/queue/reorder', { ids: reordered.map((entry) => entry.id) }), 'Queue order saved.')
  }

  const requests = (data?.requests ?? []).filter((request) => {
    if (!search.trim()) return true
    const needle = search.trim().toLowerCase()
    return (
      (request.title ?? '').toLowerCase().includes(needle) ||
      (request.supporter?.name ?? '').toLowerCase().includes(needle) ||
      (request.donationReference ?? '').toLowerCase().includes(needle)
    )
  })

  const openPreview = (request: MediaRequestItem) => {
    setPreview({
      id: request.id,
      status: request.status,
      position: 0,
      media: {
        id: request.id,
        provider: request.provider,
        url: request.url,
        videoId: request.videoId,
        title: request.title,
        thumbnailUrl: request.thumbnailUrl,
        durationSec: request.durationSec,
        message: request.message,
        priority: request.priority,
        embedUrl: request.url,
        kind: request.kind,
        mimeType: request.mimeType,
      },
    })
  }

  return (
    <div>
      <PageHeader
        eyebrow="Live studio"
        title="Media share queue"
        description="Moderate supporter media, arrange playback order, and control what appears on the overlay."
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Refresh
          </Button>
        }
      />

      <div className="mb-4 grid gap-2.5 sm:grid-cols-4">
        <Count label="Pending" value={data?.counts.PENDING ?? 0} tone="text-amber-300" icon={<Clapperboard className="h-4 w-4" />} />
        <Count label="Approved" value={data?.counts.APPROVED ?? 0} tone="text-mint" icon={<Check className="h-4 w-4" />} />
        <Count label="Played" value={data?.counts.PLAYED ?? 0} tone="text-ink" icon={<Play className="h-4 w-4" />} />
        <Count label="Rejected" value={data?.counts.REJECTED ?? 0} tone="text-coral" icon={<X className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_.8fr]">
        <Card className="overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-1.5">
                <ListMusic className="h-4 w-4 text-muted" />
                Live queue
              </CardTitle>
              <p className="mt-1 text-[10px] text-muted">One media item plays at a time. Skip and complete advance the queue automatically.</p>
            </div>
            <Badge tone={data?.queue.upcoming.length ? 'brand' : 'neutral'}>{data?.queue.upcoming.length ?? 0} queued</Badge>
          </CardHeader>
          <CardContent className="space-y-3 pt-4">
            {isLoading ? (
              <>
                <Skeleton className="h-32 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </>
            ) : data?.queue.playing ? (
              <div className="rounded-2xl border border-white/[0.1] bg-white/[0.03] p-3.5">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg bg-black/40">
                    {data.queue.playing.media.thumbnailUrl ? (
                      <img src={data.queue.playing.media.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-muted"><Film className="h-5 w-5" /></span>
                    )}
                    <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[8px] font-bold uppercase text-mint">
                      {data.queue.playing.status}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-ink">{data.queue.playing.media.title ?? 'Untitled media'}</p>
                    <p className="mt-0.5 text-[9px] text-muted">
                      {mediaKindLabel(data.queue.playing.media.kind, data.queue.playing.media.provider)} · position #{data.queue.playing.position}
                    </p>
                    {data.queue.playing.media.message ? <p className="mt-1 line-clamp-2 text-[10px] italic text-muted">“{data.queue.playing.media.message}”</p> : null}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Button size="xs" variant="outline" onClick={() => setPreview(data!.queue.playing)} leftIcon={<ExternalLink className="h-3 w-3" />}>Preview</Button>
                      {data.queue.playing.status === 'PAUSED' ? (
                        <Button size="xs" variant="success" loading={busyId === data.queue.playing.id} onClick={() => void queueAction(data!.queue.playing!, 'resume', 'Playback resumed.')} leftIcon={<Play className="h-3 w-3" />}>Resume</Button>
                      ) : (
                        <Button size="xs" variant="secondary" loading={busyId === data.queue.playing.id} onClick={() => void queueAction(data!.queue.playing!, 'pause', 'Playback paused.')}>Pause</Button>
                      )}
                      <Button size="xs" variant="ghost" loading={busyId === data.queue.playing.id} onClick={() => void queueAction(data!.queue.playing!, 'complete', 'Media completed. Queue advanced.')} leftIcon={<Check className="h-3 w-3" />}>Complete</Button>
                      <Button size="xs" variant="ghost" loading={busyId === data.queue.playing.id} onClick={() => void queueAction(data!.queue.playing!, 'skip', 'Media skipped.')} leftIcon={<SkipForward className="h-3 w-3" />}>Skip</Button>
                      <Button size="xs" variant="ghost" loading={busyId === data.queue.playing.id} onClick={() => void queueAction(data!.queue.playing!, 'replay', 'Media replayed.')} leftIcon={<RotateCcw className="h-3 w-3" />}>Replay</Button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/[0.1] bg-white/[0.015] p-5 text-center">
                <ListMusic className="mx-auto h-6 w-6 text-muted" />
                <p className="mt-2 text-[11px] font-semibold text-ink">Nothing is playing right now</p>
                <p className="mt-1 text-[10px] text-muted">Approve media from the moderation queue, then press Play on a queue item.</p>
              </div>
            )}

            <div className="border-t border-white/[0.06] pt-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">Up next</p>
                <span className="text-[9px] text-muted">{data?.queue.upcoming.length ?? 0} items</span>
              </div>
              {!isLoading && !data?.queue.upcoming.length ? (
                <p className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-4 text-center text-[10px] text-muted">The queue is empty. Approved media will appear here.</p>
              ) : (
                <div className="space-y-1.5">
                  {data?.queue.upcoming.map((item, index) => (
                    <div key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-[10px] font-bold text-muted">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-semibold text-ink">{item.media.title ?? 'Untitled media'}</p>
                        <p className="text-[9px] text-muted">{mediaKindLabel(item.media.kind, item.media.provider)}{item.media.durationSec ? ` · ${Math.round(item.media.durationSec / 60)} min` : ''}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" disabled={index === 0 || busyId === item.id} onClick={() => void move(item, -1)} aria-label="Move up">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" disabled={index === data.queue.upcoming.length - 1 || busyId === item.id} onClick={() => void move(item, 1)} aria-label="Move down">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="outline" size="xs" loading={busyId === item.id} onClick={() => void queueAction(item, 'play', 'Media is now playing.')} leftIcon={<Play className="h-3 w-3" />}>Play</Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setPreview(item)} aria-label="Preview">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" loading={busyId === item.id} onClick={() => void queueAction(item, 'delete', 'Item removed from the queue.')} aria-label="Remove from queue">
                          <Trash2 className="h-3.5 w-3.5 text-coral" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <Settings2 className="h-4 w-4 text-muted" />
                Media rules
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              <div className="space-y-1">
                <Rule label="Minimum donation" value={formatIdr(data?.settings?.mediaMinDonation ?? 0)} />
                <Rule label="Maximum video length" value={`${data?.settings?.mediaMaxDurationSec ?? 0} seconds`} />
                <Rule label="Auto-approve" value={data?.settings?.mediaAutoApprove ? 'Enabled' : 'Manual'} />
                <Rule label="Link platforms" value={(data?.settings?.enabledProviders ?? []).join(', ') || '-'} />
              </div>
              <p className="mt-3 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[9px] leading-relaxed text-muted">
                Update upload limits and permissions on the Settings page. Media that breaks the rules can be rejected with a reason that is sent to the supporter.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <Film className="h-4 w-4 text-muted" />
                Play history
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              {data?.history.length ? (
                <div className="divide-y divide-white/[0.055]">
                  {data.history.slice(0, 6).map((item) => (
                    <div key={item.id} className="flex items-center gap-2 py-2">
                      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', item.completed ? 'bg-mint' : 'bg-amber-300')} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[10px] font-medium text-ink">{item.media.title ?? 'Untitled media'}</p>
                        <p className="text-[8px] text-muted">{item.media.provider} · {timeAgo(item.playedAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-center text-[10px] text-muted">No media has been played yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Segmented
            size="sm"
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
            options={statusTabs}
          />
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, supporter, or reference" className="h-9 pl-8 text-xs" />
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-20 w-full rounded-2xl" />)}</div>
        ) : error ? (
          <div className="surface">
            <EmptyState icon={<Clapperboard className="h-5 w-5" />} title="Could not load media" description={error instanceof Error ? error.message : 'Please try again.'} action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Refresh</Button>} />
          </div>
        ) : !requests.length ? (
          <div className="surface">
            <EmptyState icon={<Clapperboard className="h-5 w-5" />} title="No media found" description={status === 'PENDING' ? 'There are no submissions waiting for moderation right now.' : 'Try another status filter.'} />
          </div>
        ) : (
          <div className="space-y-2">
            {requests.map((request) => (
              <article key={request.id} className="surface flex flex-wrap items-start gap-3 p-3.5">
                <button
                  type="button"
                  onClick={() => openPreview(request)}
                  className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-black/40"
                  aria-label="Preview media"
                >
                  {request.thumbnailUrl ? (
                    <img src={request.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : request.kind === 'IMAGE' ? (
                    <img src={request.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : request.kind === 'VIDEO' ? (
                    <video src={request.url} className="pointer-events-none h-full w-full object-cover" muted playsInline preload="metadata" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-muted">
                      <Film className="h-4 w-4" />
                    </span>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-[12px] font-semibold text-ink">{request.title ?? 'Untitled media'}</p>
                    {request.isSuspicious ? <Badge tone="coral" className="ml-2 text-[8px]">Suspicious</Badge> : null}
                    <Badge tone="neutral" className="inline-flex items-center gap-1 text-[8px]"><ProviderIcon provider={request.provider} className="h-3 w-3" />{mediaKindLabel(request.kind, request.provider)}</Badge>
                    <StatusBadge status={request.status} />
                    {request.priority ? <Badge tone="brand" className="text-[8px]">Priority</Badge> : null}
                    {request.sizeBytes ? <span className="text-[9px] text-muted">{formatNumber(Math.round(request.sizeBytes / 1024))} KB</span> : null}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] text-muted">
                    {request.supporter ? (
                      <span className="inline-flex items-center gap-1">{request.supporter.name}</span>
                    ) : <span>Anonymous supporter</span>}
                    <span>· {formatIdr(request.donationAmount)}</span>
                    {request.donationReference ? <span>· <span className="font-mono">{request.donationReference}</span></span> : null}
                    <span>· {timeAgo(request.createdAt)}</span>
                    {request.status === 'APPROVED' ? <span>· approved</span> : null}
                  </div>
                  {request.message ? <p className="mt-1 line-clamp-1 text-[10px] italic text-muted">“{request.message}”</p> : null}
                  {request.rejectionReason ? <p className="mt-1 text-[9px] text-coral">Rejected: {request.rejectionReason}</p> : null}
                  {request.isSuspicious ? <p className="mt-1 text-[9px] text-amber-300/80">Suspicious: {request.suspicionReason || 'Flagged by safety rules.'}</p> : null}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  <Button variant="ghost" size="xs" onClick={() => openPreview(request)} leftIcon={<ExternalLink className="h-3 w-3" />}>
                    Open
                  </Button>
                  {request.status === 'PENDING' ? (
                    <>
                      <Button variant="success" size="xs" loading={busyId === request.id} onClick={() => void approve(request)} leftIcon={<Check className="h-3 w-3" />}>Approve</Button>
                      <Button variant="outline" size="xs" onClick={() => { setRejectTarget(request); setReason('') }} leftIcon={<X className="h-3 w-3" />}>Reject</Button>
                    </>
                  ) : null}
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDeleteTarget(request)} aria-label="Delete media">
                    <Trash2 className="h-3.5 w-3.5 text-coral" />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-[10px] text-muted">{formatNumber(data?.pagination.total ?? 0)} media requests</p>
          <Pagination page={data?.pagination.page ?? 1} pages={data?.pagination.pages ?? 1} onChange={setPage} />
        </div>
      </div>

      <Modal
        open={Boolean(preview)}
        onOpenChange={(change) => !change && setPreview(null)}
        title={preview?.media.title ?? 'Media preview'}
        description={preview ? `${mediaKindLabel(preview.media.kind, preview.media.provider)}${preview.media.mimeType ? ` · ${preview.media.mimeType}` : ''}` : undefined}
        size="xl"
        footer={
          preview ? (
            <a href={preview.media.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] px-3.5 py-2 text-xs font-semibold text-ink hover:bg-white/[0.05]">
              <ExternalLink className="h-3.5 w-3.5" />
              Open source
            </a>
          ) : null
        }
      >
        {preview ? (
          <div className="space-y-3">
            <div className="aspect-video overflow-hidden rounded-xl border border-white/[0.08] bg-black">
              {mediaPreview(preview.media)}
            </div>
            {preview.media.message ? <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[11px] italic text-muted">“{preview.media.message}”</p> : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onOpenChange={(change) => !change && setRejectTarget(null)}
        title="Reject media submission"
        description="The reason is sent to the supporter and recorded on the creator timeline. Rejected media cannot be played."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button variant="danger" size="sm" loading={rejecting} onClick={() => void reject()}>Reject media</Button>
          </>
        }
      >
        <Field label="Rejection reason" required hint="For example: exceeds the duration limit, content does not match, or the platform is not supported.">
          <Textarea value={reason} onChange={(event) => setReason(event.target.value.slice(0, 500))} placeholder="Explain why this media was rejected…" />
        </Field>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(change) => !change && setDeleteTarget(null)}
        title="Delete media request?"
        description="The media request record is permanently removed. The original donation reference stays in the ledger."
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={() => void remove()}
      />
    </div>
  )
}

function Count({ label, value, tone, icon }: { label: string; value: number; tone: string; icon: React.ReactNode }) {
  return (
    <div className="surface flex items-center gap-2.5 px-3.5 py-3">
      <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.04]', tone)}>{icon}</span>
      <div>
        <p className="text-base font-extrabold leading-none text-ink">{value}</p>
        <p className="mt-0.5 text-[9px] text-muted">{label}</p>
      </div>
    </div>
  )
}

function Rule({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-white/[0.055] py-2 text-[10px] last:border-0">
      <span className="text-muted">{label}</span>
      <span className="max-w-[60%] truncate text-right font-semibold text-ink">{value}</span>
    </div>
  )
}
