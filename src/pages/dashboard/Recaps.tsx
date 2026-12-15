import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CalendarDays, Clapperboard, Clock3, Plus, Sparkles, Trophy, Users } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Progress,
  Skeleton,
  StatCard,
} from '@/components/ui'
import { api, errorMessage } from '@/lib/api'
import { formatDateTime, formatIdr, percent } from '@/lib/utils'

type RecapStats = {
  totalDonations: number
  donationCount: number
  supporterCount: number
  topDonation: { amount: number; donorName: string } | null
  achievementsUnlocked: number
  mediaPlayed: number
  goals: Array<{ title: string; currentAmount: number; targetAmount: number; status: string }>
}

type StreamRecap = {
  id: string
  title: string
  startedAt: string
  endedAt: string
  stats: RecapStats
  createdAt: string
}

function localInput(value: Date) {
  const offset = value.getTimezoneOffset() * 60000
  return new Date(value.getTime() - offset).toISOString().slice(0, 16)
}

function durationLabel(startedAt: string, endedAt: string) {
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime()
  if (!Number.isFinite(ms) || ms <= 0) return '-'
  const hours = Math.floor(ms / 3600000)
  const minutes = Math.round((ms % 3600000) / 60000)
  return hours ? `${hours} hr ${minutes} min` : `${minutes} min`
}

export function RecapsPage() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [startedAt, setStartedAt] = useState(localInput(new Date(Date.now() - 3 * 3600000)))
  const [endedAt, setEndedAt] = useState(localInput(new Date()))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['recaps'],
    queryFn: () => api.get<{ recaps: StreamRecap[] }>('/creator/recaps'),
  })

  const recaps = data?.recaps ?? []
  const latest = recaps[0]
  const totalSessions = recaps.length
  const lifetimeStats = recaps.reduce(
    (sum, recap) => ({
      donations: sum.donations + (recap.stats?.totalDonations ?? 0),
      supporters: sum.supporters + (recap.stats?.supporterCount ?? 0),
    }),
    { donations: 0, supporters: 0 },
  )

  const openCreate = () => {
    setTitle('')
    setStartedAt(localInput(new Date(Date.now() - 3 * 3600000)))
    setEndedAt(localInput(new Date()))
    setFormError(null)
    setOpen(true)
  }

  const submit = async () => {
    setFormError(null)
    if (title.trim().length < 2) return setFormError('Recap title must be at least 2 characters.')
    if (!startedAt || !endedAt) return setFormError('Both start and end times are required.')
    if (new Date(startedAt) >= new Date(endedAt)) return setFormError('Start time must be before end time.')
    setSaving(true)
    try {
      await api.post('/creator/recaps', {
        title: title.trim(),
        startedAt: new Date(startedAt).toISOString(),
        endedAt: new Date(endedAt).toISOString(),
      })
      toast.success('Stream recap created from donation data in that time range.')
      setOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['recaps'] })
      await refetch()
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Live recap"
        title="Stream recap"
        description="An automatic summary of donations, supporters, achievements, media, and goals during a stream time range."
        actions={<Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>Create recap</Button>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Recorded sessions" value={totalSessions} hint={latest ? `Latest ${formatDateTime(latest.endedAt)}` : 'No sessions yet'} icon={<Clapperboard className="h-4 w-4" />} />
        <StatCard label="Donations in recaps" value={formatIdr(lifetimeStats.donations)} hint="Combined across all recaps" tone="mint" icon={<Sparkles className="h-4 w-4" />} />
        <StatCard label="Unique supporters" value={lifetimeStats.supporters} hint="Counted per session" tone="blue" icon={<Users className="h-4 w-4" />} />
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="space-y-3">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-44 w-full rounded-2xl" />)}</div>
        ) : error ? (
          <div className="surface">
            <EmptyState
              icon={<Clapperboard className="h-5 w-5" />}
              title="Failed to load recaps"
              description={error instanceof Error ? error.message : 'Try again.'}
              action={<Button size="sm" variant="outline" onClick={() => void refetch()}>Reload</Button>}
            />
          </div>
        ) : !recaps.length ? (
          <div className="surface">
            <EmptyState
              icon={<Clapperboard className="h-5 w-5" />}
              title="No stream recaps yet"
              description="After a stream ends, create a recap for the stream time range to review performance and share it with your community."
              action={<Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>Create your first recap</Button>}
            />
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {recaps.map((recap) => {
              const stats = recap.stats ?? {
                totalDonations: 0,
                donationCount: 0,
                supporterCount: 0,
                topDonation: null,
                achievementsUnlocked: 0,
                mediaPlayed: 0,
                goals: [],
              }
              return (
                <Card key={recap.id} className="overflow-hidden">
                  <div className="border-b border-white/[0.06] bg-gradient-to-r from-white/[0.06] to-transparent px-5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">Stream recap</p>
                        <h2 className="mt-1 truncate text-sm font-bold text-ink">{recap.title}</h2>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] text-muted">
                          <span className="inline-flex items-center gap-1"><CalendarDays className="h-2.5 w-2.5" />{formatDateTime(recap.startedAt)}</span>
                          <span>→</span>
                          <span>{formatDateTime(recap.endedAt)}</span>
                          <Badge tone="neutral" className="text-[8px]"><Clock3 className="h-2.5 w-2.5" />{durationLabel(recap.startedAt, recap.endedAt)}</Badge>
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-4">
                    <RecapStat label="Donations" value={formatIdr(stats.totalDonations)} tone="text-mint" />
                    <RecapStat label="Transactions" value={String(stats.donationCount)} />
                    <RecapStat label="Supporters" value={String(stats.supporterCount)} />
                    <RecapStat label="Media" value={String(stats.mediaPlayed)} />
                  </div>

                  <div className="space-y-2 px-4 pb-4">
                    {stats.topDonation ? (
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/15 bg-amber-400/[0.05] px-3 py-2">
                        <span className="flex items-center gap-1.5 text-[10px] text-amber-200"><Trophy className="h-3 w-3" />Top donation</span>
                        <span className="text-[10px] font-semibold text-ink">{stats.topDonation.donorName} · {formatIdr(stats.topDonation.amount)}</span>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                      <span className="flex items-center gap-1.5 text-[10px] text-muted"><Trophy className="h-3 w-3" />Achievements unlocked</span>
                      <span className="text-[10px] font-bold text-ink">{stats.achievementsUnlocked}</span>
                    </div>

                    {stats.goals.length ? (
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                        <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">Goal progress</p>
                        <div className="mt-2 space-y-1.5">
                          {stats.goals.slice(0, 3).map((goal) => (
                            <div key={goal.title}>
                              <div className="flex items-center justify-between gap-2 text-[9px]">
                                <span className="truncate text-muted">{goal.title}</span>
                                <span className="shrink-0 font-semibold text-ink">{Math.round(percent(goal.currentAmount, goal.targetAmount))}%</span>
                              </div>
                              <Progress value={percent(goal.currentAmount, goal.targetAmount)} size="sm" className="mt-0.5" />
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Create stream recap"
        description="The system calculates statistics from successful donations within the time range you select. No data is manipulated."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="sm" loading={saving} onClick={() => void submit()}>Create recap</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <Field label="Session title" required>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} placeholder="Late night gaming = December 12" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start" required>
              <Input type="datetime-local" value={startedAt} onChange={(event) => setStartedAt(event.target.value)} />
            </Field>
            <Field label="End" required>
              <Input type="datetime-local" value={endedAt} onChange={(event) => setEndedAt(event.target.value)} />
            </Field>
          </div>
          <Alert tone="info">Recaps are calculated from paid donations. Pending or failed donations are not included.</Alert>
        </div>
      </Modal>
    </div>
  )
}

function RecapStat({ label, value, tone = 'text-ink' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
      <p className="text-[8px] font-bold uppercase tracking-[0.1em] text-muted">{label}</p>
      <p className={`mt-0.5 truncate text-[11px] font-extrabold ${tone}`}>{value}</p>
    </div>
  )
}
