import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Check,
  ExternalLink,
  Film,
  Flag,
  MessageSquareWarning,
  ShieldAlert,
  X,
} from 'lucide-react'
import {
  Alert,
  Avatar,
  Badge,
  Button,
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
import { DataTable, QueryState, TableRow, TableScroll, TableShell, Td, Th } from '@/components/DataTable'
import { api, errorMessage, qs } from '@/lib/api'
import { formatDateTime, formatIdr, timeAgo } from '@/lib/utils'

type PaginationShape = { page: number; pageSize: number; total: number; pages: number }

type AdminMedia = {
  id: string
  provider: string
  kind?: 'LINK' | 'IMAGE' | 'VIDEO' | null
  url: string
  title: string | null
  thumbnailUrl: string | null
  message: string | null
  donationAmount: number
  status: string
  rejectionReason: string | null
  createdAt: string
  creator: { id: string; username: string; displayName: string }
  supporter: { name: string } | null
  donorViewerId: string | null
}

type MediaResponse = { requests: AdminMedia[]; pagination: PaginationShape }

const mediaStatuses = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'ALL', label: 'All' },
]

export function AdminMediaPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('PENDING')
  const [page, setPage] = useState(1)
  const [rejectTarget, setRejectTarget] = useState<AdminMedia | null>(null)
  const [reason, setReason] = useState('')
  const [working, setWorking] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-media', status, page],
    queryFn: () => api.get<MediaResponse>(`/admin/media${qs({ status, page, pageSize: 15 })}`),
    refetchInterval: 45_000,
  })

  const moderate = async (media: AdminMedia, action: 'APPROVE' | 'REJECT', rejectionReason?: string) => {
    setWorking(media.id)
    try {
      await api.patch(`/admin/media/${media.id}/moderate`, { action, reason: rejectionReason })
      toast.success(action === 'APPROVE' ? 'Media approved and added to the queue.' : 'Media rejected.')
      setRejectTarget(null)
      setReason('')
      await queryClient.invalidateQueries({ queryKey: ['admin-media'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setWorking(null)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Moderation"
        title="Platform media queue"
        description="Review shared media across creators. Admin moderation is recorded in the activity log and sends notifications to creators and donors."
        actions={<Button variant="outline" size="sm" onClick={() => void refetch()}>Reload</Button>}
      />

      <div className="mb-3">
        <Segmented size="sm" value={status} onChange={(value) => { setStatus(value); setPage(1) }} options={mediaStatuses} />
      </div>

      {isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-24 w-full rounded-2xl" />)}</div>
      ) : error ? (
        <div className="surface p-4 text-xs text-muted">Failed to load media: {error instanceof Error ? error.message : 'Try again.'}</div>
      ) : !data?.requests.length ? (
        <div className="surface py-10 text-center">
          <Film className="mx-auto h-6 w-6 text-muted" />
          <p className="mt-2 text-sm font-semibold text-ink">No media</p>
          <p className="mt-1 text-[10px] text-muted">No media requests with this status yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {data.requests.map((media) => (
            <article key={media.id} className="surface flex flex-wrap items-start gap-3 p-3.5">
              <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg bg-black/40">
                {media.thumbnailUrl ? (
                  <img src={media.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <span className="flex h-full items-center justify-center text-muted"><Film className="h-5 w-5" /></span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-[12px] font-semibold text-ink">{media.title ?? 'Untitled media'}</p>
                  <Badge tone="neutral" className="text-[8px]">{media.provider}</Badge>
                  {media.kind ? <Badge tone="neutral" className="text-[8px]">{media.kind}</Badge> : null}
                  <StatusBadge status={media.status} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] text-muted">
                  <a href={`/@${media.creator.username}`} target="_blank" rel="noreferrer" className="font-semibold text-ink hover:underline">@{media.creator.username}</a>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1"><Avatar name={media.supporter?.name} size={14} />{media.supporter?.name ?? 'Anonymous'}</span>
                  <span>· {formatIdr(media.donationAmount)}</span>
                  <span>· {timeAgo(media.createdAt)}</span>
                  <a href={media.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ink hover:underline"><ExternalLink className="h-2.5 w-2.5" />source</a>
                </div>
                {media.message ? <p className="mt-1 line-clamp-2 text-[10px] italic text-muted">“{media.message}”</p> : null}
                {media.rejectionReason ? <p className="mt-1 text-[9px] text-coral">Rejected: {media.rejectionReason}</p> : null}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {media.status === 'PENDING' ? (
                  <>
                    <Button size="xs" variant="success" loading={working === media.id} onClick={() => void moderate(media, 'APPROVE')} leftIcon={<Check className="h-3 w-3" />}>Approve</Button>
                    <Button size="xs" variant="outline" onClick={() => { setRejectTarget(media); setReason('') }} leftIcon={<X className="h-3 w-3" />}>Reject</Button>
                  </>
                ) : (
                  <span className="text-[9px] text-muted">{media.status.toLowerCase()}</span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="mt-3">
        <Pagination page={data?.pagination.page ?? 1} pages={data?.pagination.pages ?? 1} total={data?.pagination.total} onChange={setPage} />
      </div>

      <Modal
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => !open && setRejectTarget(null)}
        title="Reject shared media"
        description="The reason will be sent to the creator and donor as a notification."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              size="sm"
              loading={Boolean(working)}
              disabled={!reason.trim()}
              onClick={() => rejectTarget && void moderate(rejectTarget, 'REJECT', reason.trim())}
            >
              Reject media
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Alert tone="warning">Be specific with the reason: duration exceeds the limit, content is not suitable, or the platform is not supported.</Alert>
          <Field label="Rejection reason" required>
            <Textarea value={reason} onChange={(event) => setReason(event.target.value.slice(0, 500))} placeholder="Explain the reason for rejection…" />
          </Field>
        </div>
      </Modal>
    </div>
  )
}

/* ------------------------------------------------------------------ reports */

type AdminReport = {
  id: string
  targetType: string
  targetId: string
  reason: string
  details: string | null
  status: 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED'
  resolution: string | null
  createdAt: string
  resolvedAt: string | null
  reporter: { id: string; name: string; email: string } | null
  creator: { username: string; displayName: string } | null
  resolvedBy: { name: string } | null
}

type ReportsResponse = { reports: AdminReport[]; pagination: PaginationShape }

const reportStatuses = [
  { value: 'OPEN', label: 'Open' },
  { value: 'REVIEWING', label: 'Under review' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'DISMISSED', label: 'Dismissed' },
  { value: 'ALL', label: 'All' },
]

export function AdminReportsPage() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('OPEN')
  const [page, setPage] = useState(1)
  const [target, setTarget] = useState<AdminReport | null>(null)
  const [nextStatus, setNextStatus] = useState<AdminReport['status']>('REVIEWING')
  const [resolution, setResolution] = useState('')
  const [working, setWorking] = useState(false)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-reports', status, page],
    queryFn: () => api.get<ReportsResponse>(`/admin/reports${qs({ status, page, pageSize: 15 })}`),
  })

  const open = (report: AdminReport) => {
    setTarget(report)
    setNextStatus(report.status === 'OPEN' ? 'REVIEWING' : report.status === 'REVIEWING' ? 'RESOLVED' : report.status)
    setResolution(report.resolution ?? '')
  }

  const submit = async () => {
    if (!target) return
    if ((nextStatus === 'RESOLVED' || nextStatus === 'DISMISSED') && !resolution.trim()) {
      toast.error('Enter a resolution before closing the report.')
      return
    }
    setWorking(true)
    try {
      await api.patch(`/admin/reports/${target.id}`, { status: nextStatus, resolution: resolution.trim() || undefined })
      toast.success('Report updated.')
      setTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['admin-reports'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setWorking(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Moderation"
        title="User reports"
        description="Follow up on reports about content or behavior. Resolutions are kept for auditing and do not delete evidence."
        actions={<Button variant="outline" size="sm" onClick={() => void refetch()}>Reload</Button>}
      />

      <div className="mb-3">
        <Segmented size="sm" value={status} onChange={(value) => { setStatus(value); setPage(1) }} options={reportStatuses} />
      </div>

      <TableShell>
        <TableScroll>
          <DataTable>
            <thead>
              <tr>
                <Th>Report</Th>
                <Th>Target</Th>
                <Th>Reporter</Th>
                <Th>Status</Th>
                <Th>Time</Th>
                <Th>Resolution</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              <QueryState
                loading={isLoading}
                error={error}
                empty={!data?.reports.length}
                emptyTitle="No reports"
                emptyDescription="No reports with this status yet."
                onRetry={() => void refetch()}
                columns={7}
              >
                {data?.reports.map((report) => (
                  <TableRow key={report.id}>
                    <Td>
                      <p className="text-[11px] font-semibold text-ink">{report.reason}</p>
                      {report.details ? <p className="mt-0.5 line-clamp-2 max-w-[280px] text-[9px] text-muted">{report.details}</p> : null}
                      <p className="mt-0.5 font-mono text-[8px] text-muted">{report.id}</p>
                    </Td>
                    <Td>
                      <Badge tone="neutral" className="text-[8px]">{report.targetType}</Badge>
                      {report.creator ? (
                        <p className="mt-1 text-[9px] text-muted">@{report.creator.username}</p>
                      ) : null}
                      <p className="font-mono text-[8px] text-muted">{report.targetId}</p>
                    </Td>
                    <Td>
                      {report.reporter ? (
                        <>
                          <p className="text-[10px] font-semibold text-ink">{report.reporter.name}</p>
                          <p className="text-[8px] text-muted">{report.reporter.email}</p>
                        </>
                      ) : <span className="text-[9px] text-muted">Anonymous</span>}
                    </Td>
                    <Td><StatusBadge status={report.status} /></Td>
                    <Td className="whitespace-nowrap text-[9px] text-muted">
                      <p>{formatDateTime(report.createdAt)}</p>
                      {report.resolvedAt ? <p>resolved {timeAgo(report.resolvedAt)}</p> : null}
                    </Td>
                    <Td className="max-w-[200px]">
                      {report.resolution ? <p className="line-clamp-2 text-[9px] text-muted">{report.resolution}</p> : <span className="text-[9px] text-muted">-</span>}
                      {report.resolvedBy ? <p className="text-[8px] text-muted">by {report.resolvedBy.name}</p> : null}
                    </Td>
                    <Td>
                      <Button size="xs" variant="outline" onClick={() => open(report)} leftIcon={<MessageSquareWarning className="h-3 w-3" />}>
                        Review
                      </Button>
                    </Td>
                  </TableRow>
                ))}
              </QueryState>
            </tbody>
          </DataTable>
        </TableScroll>
      </TableShell>

      <div className="mt-3">
        <Pagination page={data?.pagination.page ?? 1} pages={data?.pagination.pages ?? 1} total={data?.pagination.total} onChange={setPage} />
      </div>

      <Modal
        open={Boolean(target)}
        onOpenChange={(open) => !open && setTarget(null)}
        title="Follow up on report"
        description={target ? `${target.targetType} · ${target.targetId}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setTarget(null)}>Cancel</Button>
            <Button size="sm" loading={working} onClick={() => void submit()}>Save action</Button>
          </>
        }
      >
        {target ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <p className="text-[10px] font-bold text-ink">{target.reason}</p>
              {target.details ? <p className="mt-1 text-[10px] leading-relaxed text-muted">{target.details}</p> : null}
              <p className="mt-2 text-[9px] text-muted">Reported {formatDateTime(target.createdAt)}</p>
            </div>
            <Field label="New status" required>
              <div className="grid gap-2 sm:grid-cols-4">
                {(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setNextStatus(option)}
                    className={`rounded-xl border px-2 py-2 text-[10px] font-semibold transition-colors ${nextStatus === option ? 'border-white/[0.28] bg-white/[0.08] text-ink' : 'border-white/[0.07] bg-white/[0.02] text-muted hover:border-white/[0.15]'}`}
                  >
                    {option === 'OPEN' ? 'Open' : option === 'REVIEWING' ? 'Under review' : option === 'RESOLVED' ? 'Resolved' : 'Dismissed'}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Resolution" hint="Required when closing the report. Not visible to the public.">
              <Textarea value={resolution} onChange={(event) => setResolution(event.target.value)} maxLength={1000} placeholder="Actions taken, evidence, and decision notes…" />
            </Field>
            {target.creator ? (
              <p className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[9px] text-muted">
                Related creator: <a href={`/@${target.creator.username}`} target="_blank" rel="noreferrer" className="font-semibold text-ink hover:underline">@{target.creator.username}</a> · {target.creator.displayName}
              </p>
            ) : null}
            <Alert tone="info" icon={<Flag className="h-4 w-4" />}>Closed reports are still stored permanently for auditing.</Alert>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
