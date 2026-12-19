import {
  useState } from 'react'
import { useQuery,
  useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Flag,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Zap,
  } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Progress,
  Segmented,
  Select,
  Skeleton,
  Switch,
  Textarea,
} from '@/components/ui'
import { Modal, ConfirmDialog } from '@/components/Modal'
import { api, errorMessage } from '@/lib/api'
import { cn, formatDate, formatDateTime, formatIdr, percent, timeAgo } from '@/lib/utils'

type Poll = {
  id: string
  question: string
  status: 'DRAFT' | 'ACTIVE' | 'CLOSED'
  minDonation: number
  endsAt: string | null
  createdAt: string
  totalVotes: number
  options: Array<{ id: string; label: string; votes: number }>
}

type Challenge = {
  id: string
  title: string
  description: string | null
  targetAmount: number
  currentAmount: number
  rewardDescription: string | null
  startsAt: string
  endsAt: string
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED'
}

type ActionType = 'SOUND' | 'ANIMATION' | 'ALERT' | 'CUSTOM'

type InteractiveAction = {
  id: string
  name: string
  type: ActionType
  minAmount: number
  config: Record<string, unknown>
  maxUsesPerStream: number
  cooldownSec: number
  isActive: boolean
}

type Tab = 'polls' | 'challenges' | 'actions'

const actionTypeLabel: Record<ActionType, string> = {
  SOUND: 'Sound',
  ANIMATION: 'Animation',
  ALERT: 'Alert',
  CUSTOM: 'Custom',
}

const statusOptions: Array<{ value: Poll['status']; label: string }> = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'CLOSED', label: 'Closed' },
]

const challengeStatusLabels: Record<Challenge['status'], string> = {
  ACTIVE: 'Active',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
}

function defaultDate(days: number) {
  const date = new Date(Date.now() + days * 86400000)
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function EngagementPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('polls')

  const pollsQuery = useQuery({ queryKey: ['polls'], queryFn: () => api.get<{ polls: Poll[] }>('/creator/polls') })
  const challengesQuery = useQuery({ queryKey: ['challenges'], queryFn: () => api.get<{ challenges: Challenge[] }>('/creator/challenges') })
  const actionsQuery = useQuery({ queryKey: ['actions'], queryFn: () => api.get<{ actions: InteractiveAction[] }>('/creator/actions') })

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['polls'] }),
      queryClient.invalidateQueries({ queryKey: ['challenges'] }),
      queryClient.invalidateQueries({ queryKey: ['actions'] }),
    ])
  }

  const polls = pollsQuery.data?.polls ?? []
  const challenges = challengesQuery.data?.challenges ?? []
  const actions = actionsQuery.data?.actions ?? []
  const activePolls = polls.filter((poll) => poll.status === 'ACTIVE').length
  const activeChallenges = challenges.filter((challenge) => challenge.status === 'ACTIVE').length

  return (
    <div>
      <PageHeader
        eyebrow="Engagement"
        title="Community engagement"
        description="Polls, community challenges, and interactive actions triggered by supporter donations."
      />

      <div className="mb-4 grid gap-2.5 sm:grid-cols-3">
        <MiniStat label="Active polls" value={String(activePolls)} hint={`${polls.length} polls total`} icon={<BarChart3 className="h-4 w-4 text-ink" />} />
        <MiniStat label="Active challenges" value={String(activeChallenges)} hint={`${challenges.length} challenges total`} icon={<Flag className="h-4 w-4 text-coral" />} />
        <MiniStat label="Active actions" value={String(actions.filter((action) => action.isActive).length)} hint={`${actions.length} actions total`} icon={<Zap className="h-4 w-4 text-mint" />} />
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: 'polls', label: 'Polls', count: polls.length },
          { value: 'challenges', label: 'Challenges', count: challenges.length },
          { value: 'actions', label: 'Actions', count: actions.length },
        ]}
      />

      {tab === 'polls' ? (
        <PollsSection polls={polls} loading={pollsQuery.isLoading} error={pollsQuery.error} onRefresh={refresh} />
      ) : null}
      {tab === 'challenges' ? (
        <ChallengesSection challenges={challenges} loading={challengesQuery.isLoading} error={challengesQuery.error} onRefresh={refresh} />
      ) : null}
      {tab === 'actions' ? (
        <ActionsSection actions={actions} loading={actionsQuery.isLoading} error={actionsQuery.error} onRefresh={refresh} />
      ) : null}
    </div>
  )
}

function MiniStat({ label, value, hint, icon }: { label: string; value: string; hint: string; icon: React.ReactNode }) {
  return (
    <div className="surface flex items-center gap-3 p-4">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03]">{icon}</span>
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
        <p className="text-lg font-extrabold leading-tight text-ink">{value}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ polls */

function PollsSection({ polls, loading, error, onRefresh }: { polls: Poll[]; loading: boolean; error: unknown; onRefresh: () => Promise<void> }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [minDonation, setMinDonation] = useState('10000')
  const [endsAt, setEndsAt] = useState(defaultDate(3))
  const [status, setStatus] = useState<Poll['status']>('ACTIVE')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Poll | null>(null)
  const [deleting, setDeleting] = useState(false)

  const openCreate = () => {
    setQuestion('')
    setOptions(['', ''])
    setMinDonation('10000')
    setEndsAt(defaultDate(3))
    setStatus('ACTIVE')
    setFormError(null)
    setOpen(true)
  }

  const submit = async () => {
    setFormError(null)
    const cleanOptions = options.map((option) => option.trim()).filter(Boolean)
    if (question.trim().length < 3) return setFormError('Question must be at least 3 characters.')
    if (cleanOptions.length < 2) return setFormError('Add at least two answer options.')
    if (new Set(cleanOptions).size !== cleanOptions.length) return setFormError('Options must be unique.')
    setSaving(true)
    try {
      await api.post('/creator/polls', {
        question: question.trim(),
        options: cleanOptions,
        minDonation: Number(minDonation) || 0,
        endsAt: endsAt ? new Date(endsAt).toISOString() : '',
        status,
      })
      toast.success('Poll created.')
      setOpen(false)
      await onRefresh()
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  const updateStatus = async (poll: Poll, next: Poll['status']) => {
    try {
      await api.patch(`/creator/polls/${poll.id}`, { status: next })
      toast.success('Poll status updated.')
      await queryClient.invalidateQueries({ queryKey: ['polls'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  const remove = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/creator/polls/${deleteTarget.id}`)
      toast.success('Poll deleted.')
      setDeleteTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['polls'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">Supporters vote alongside a successfully paid donation.</p>
        <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>New poll</Button>
      </div>

      {loading ? (
        <div className="grid gap-3 lg:grid-cols-2">{[0, 1].map((item) => <Skeleton key={item} className="h-52 w-full rounded-2xl" />)}</div>
      ) : error ? (
        <div className="surface"><EmptyState icon={<BarChart3 className="h-5 w-5" />} title="Failed to load polls" description={error instanceof Error ? error.message : 'Please try again.'} /></div>
      ) : !polls.length ? (
        <div className="surface">
          <EmptyState icon={<BarChart3 className="h-5 w-5" />} title="No polls yet" description="Create a poll to let your community choose what comes next." action={<Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>Create poll</Button>} />
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {polls.map((poll) => {
            const leading = Math.max(...poll.options.map((option) => option.votes), 0)
            return (
              <article key={poll.id} className="surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={poll.status === 'ACTIVE' ? 'success' : poll.status === 'DRAFT' ? 'neutral' : 'danger'}>{statusOptions.find((option) => option.value === poll.status)?.label ?? poll.status}</Badge>
                      <span className="text-xs text-muted">Min. {formatIdr(poll.minDonation)}</span>
                      {poll.endsAt ? <span className="text-xs text-muted">· {formatDate(poll.endsAt)}</span> : null}
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-ink">{poll.question}</h3>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Select
                      value={poll.status}
                      onChange={(event) => void updateStatus(poll, event.target.value as Poll['status'])}
                      className="h-8 w-[92px] text-xs"
                      aria-label="Poll status"
                    >
                      {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </Select>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleteTarget(poll)} aria-label="Delete poll">
                      <Trash2 className="h-3.5 w-3.5 text-coral" />
                    </Button>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {poll.options.map((option) => {
                    const share = poll.totalVotes ? (option.votes / poll.totalVotes) * 100 : 0
                    const isLeading = option.votes === leading && leading > 0
                    return (
                      <div key={option.id}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={cn('truncate', isLeading ? 'font-semibold text-ink' : 'text-muted')}>{option.label}</span>
                          <span className={cn('shrink-0 font-semibold', isLeading ? 'text-mint' : 'text-muted')}>{option.votes} · {Math.round(share)}%</span>
                        </div>
                        <Progress value={share} size="sm" className="mt-1" barClassName={isLeading ? 'bg-ink' : undefined} />
                      </div>
                    )
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-xs text-muted">
                  <span>{poll.totalVotes} votes · created {timeAgo(poll.createdAt)}</span>
                  {poll.endsAt ? <span>Ends {formatDateTime(poll.endsAt)}</span> : <span>No end date</span>}
                </div>
              </article>
            )
          })}
        </div>
      )}

      <Modal
        open={open}
        onOpenChange={setOpen}
        title="New poll"
        description="Votes are counted from paid donations. One vote per supporter per poll."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="sm" loading={saving} onClick={() => void submit()}>Create poll</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <Field label="Question" required>
            <Input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="What content should we create next week?" maxLength={255} />
          </Field>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink/90">Answer options</p>
            <div className="space-y-2">
              {options.map((option, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Input
                    value={option}
                    onChange={(event) => {
                      const next = [...options]
                      next[index] = event.target.value
                      setOptions(next)
                    }}
                    placeholder={`Option ${index + 1}`}
                    maxLength={160}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9"
                    disabled={options.length <= 2}
                    onClick={() => setOptions(options.filter((_, itemIndex) => itemIndex !== index))}
                    aria-label="Remove option"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-coral" />
                  </Button>
                </div>
              ))}
            </div>
            <Button
              variant="outline"
              size="xs"
              className="mt-2"
              disabled={options.length >= 8}
              onClick={() => setOptions([...options, ''])}
              leftIcon={<Plus className="h-3 w-3" />}
            >
              Add option
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Minimum donation (IDR)">
              <Input type="number" min={0} step={1000} value={minDonation} onChange={(event) => setMinDonation(event.target.value)} />
            </Field>
            <Field label="Ends">
              <Input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
            </Field>
            <Field label="Status">
              <Select value={status} onChange={(event) => setStatus(event.target.value as Poll['status'])}>
                {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </Select>
            </Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(change) => !change && setDeleteTarget(null)}
        title="Delete poll?"
        description="The poll and its votes will be permanently deleted. Donations are not affected."
        confirmLabel="Delete poll"
        loading={deleting}
        onConfirm={() => void remove()}
      />
    </div>
  )
}

/* -------------------------------------------------------------- challenges */

function ChallengesSection({ challenges, loading, error, onRefresh }: { challenges: Challenge[]; loading: boolean; error: unknown; onRefresh: () => Promise<void> }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [targetAmount, setTargetAmount] = useState('1000000')
  const [reward, setReward] = useState('')
  const [startsAt, setStartsAt] = useState(defaultDate(0))
  const [endsAt, setEndsAt] = useState(defaultDate(7))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Challenge | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const openCreate = () => {
    setTitle('')
    setDescription('')
    setTargetAmount('1000000')
    setReward('')
    setStartsAt(defaultDate(0))
    setEndsAt(defaultDate(7))
    setFormError(null)
    setOpen(true)
  }

  const submit = async () => {
    setFormError(null)
    if (title.trim().length < 3) return setFormError('Title must be at least 3 characters.')
    if (!Number(targetAmount) || Number(targetAmount) < 10000) return setFormError('Target must be at least Rp10,000.')
    if (!startsAt || !endsAt) return setFormError('Start and end dates are required.')
    if (new Date(startsAt) >= new Date(endsAt)) return setFormError('Start date must be before the end date.')
    setSaving(true)
    try {
      await api.post('/creator/challenges', {
        title: title.trim(),
        description: description.trim(),
        targetAmount: Number(targetAmount),
        rewardDescription: reward.trim(),
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
      })
      toast.success('Community challenge created.')
      setOpen(false)
      await onRefresh()
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  const setStatus = async (challenge: Challenge, status: Challenge['status']) => {
    try {
      await api.patch(`/creator/challenges/${challenge.id}`, { status })
      toast.success(status === 'COMPLETED' ? 'Challenge completed.' : 'Challenge status updated.')
      await queryClient.invalidateQueries({ queryKey: ['challenges'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  const cancel = async () => {
    if (!cancelTarget) return
    setCancelling(true)
    try {
      await api.delete(`/creator/challenges/${cancelTarget.id}`)
      toast.success('Challenge cancelled.')
      setCancelTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['challenges'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">Challenges run for a set date range and show community donation progress.</p>
        <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>New challenge</Button>
      </div>

      {loading ? (
        <div className="grid gap-3 lg:grid-cols-2">{[0, 1].map((item) => <Skeleton key={item} className="h-52 w-full rounded-2xl" />)}</div>
      ) : error ? (
        <div className="surface"><EmptyState icon={<Flag className="h-5 w-5" />} title="Failed to load challenges" description={error instanceof Error ? error.message : 'Please try again.'} /></div>
      ) : !challenges.length ? (
        <div className="surface">
          <EmptyState icon={<Flag className="h-5 w-5" />} title="No challenges yet" description="Community challenges give supporters a shared goal and a clear reward." action={<Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>Create challenge</Button>} />
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {challenges.map((challenge) => {
            const progress = percent(challenge.currentAmount, challenge.targetAmount)
            const active = challenge.status === 'ACTIVE'
            return (
              <article key={challenge.id} className={cn('surface p-4', !active && 'opacity-75')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={active ? 'success' : challenge.status === 'COMPLETED' ? 'neutral' : 'danger'}>{challengeStatusLabels[challenge.status]}</Badge>
                      <span className="inline-flex items-center gap-1 text-xs text-muted"><CalendarDays className="h-2.5 w-2.5" />{formatDate(challenge.startsAt)} – {formatDate(challenge.endsAt)}</span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-ink">{challenge.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{challenge.description ?? 'No description.'}</p>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex items-end justify-between text-xs">
                    <span className="font-bold text-ink">{formatIdr(challenge.currentAmount)}</span>
                    <span className="text-muted">Target {formatIdr(challenge.targetAmount)}</span>
                  </div>
                  <Progress value={progress} className="mt-1.5" />
                  <p className="mt-1 text-xs text-muted">{Math.round(progress)}% reached · Ends {formatDate(challenge.endsAt)}</p>
                </div>

                {challenge.rewardDescription ? (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                    <Trophy className="mt-0.5 h-3 w-3 shrink-0 text-amber-300" />
                    <p className="text-xs leading-relaxed text-muted"><span className="font-semibold text-ink">Reward: </span>{challenge.rewardDescription}</p>
                  </div>
                ) : null}

                {active ? (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-3">
                    <Button variant="outline" size="xs" onClick={() => void setStatus(challenge, 'COMPLETED')} leftIcon={<CheckCircle2 className="h-3 w-3" />}>Complete</Button>
                    <Button variant="ghost" size="xs" onClick={() => setCancelTarget(challenge)} leftIcon={<Trash2 className="h-3 w-3 text-coral" />} className="text-coral hover:text-coral">Cancel</Button>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}

      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Community challenge"
        description="Challenges only track donation progress. Rewards are fulfilled manually by the creator."
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="sm" loading={saving} onClick={() => void submit()}>Create challenge</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <Field label="Title" required>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} placeholder="12-hour marathon" />
          </Field>
          <Field label="Description">
            <Textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} placeholder="Explain the challenge rules and goal…" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Donation target (IDR)" required>
              <Input type="number" min={10000} step={10000} value={targetAmount} onChange={(event) => setTargetAmount(event.target.value)} />
            </Field>
            <Field label="Reward">
              <Input value={reward} onChange={(event) => setReward(event.target.value)} maxLength={500} placeholder="Custom emote + 1 hour karaoke" />
            </Field>
            <Field label="Start" required>
              <Input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
            </Field>
            <Field label="End" required>
              <Input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
            </Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(change) => !change && setCancelTarget(null)}
        title="Cancel challenge?"
        description="The challenge will be marked as cancelled and hidden from the creator page. Donations are kept."
        confirmLabel="Cancel challenge"
        loading={cancelling}
        onConfirm={() => void cancel()}
      />
    </div>
  )
}

/* ----------------------------------------------------------------- actions */

function ActionsSection({ actions, loading, error, onRefresh }: { actions: InteractiveAction[]; loading: boolean; error: unknown; onRefresh: () => Promise<void> }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ id: '', name: '', type: 'ALERT' as ActionType, minAmount: '25000', maxUsesPerStream: '10', cooldownSec: '30', isActive: true })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<InteractiveAction | null>(null)
  const [deleting, setDeleting] = useState(false)

  const openCreate = () => {
    setForm({ id: '', name: '', type: 'ALERT', minAmount: '25000', maxUsesPerStream: '10', cooldownSec: '30', isActive: true })
    setFormError(null)
    setOpen(true)
  }

  const openEdit = (action: InteractiveAction) => {
    setForm({
      id: action.id,
      name: action.name,
      type: action.type,
      minAmount: String(action.minAmount),
      maxUsesPerStream: String(action.maxUsesPerStream),
      cooldownSec: String(action.cooldownSec),
      isActive: action.isActive,
    })
    setFormError(null)
    setOpen(true)
  }

  const submit = async () => {
    setFormError(null)
    if (form.name.trim().length < 2) return setFormError('Action name must be at least 2 characters.')
    if (!Number(form.minAmount) || Number(form.minAmount) < 1000) return setFormError('Minimum action amount is Rp1,000.')
    const payload = {
      name: form.name.trim(),
      type: form.type,
      minAmount: Number(form.minAmount),
      maxUsesPerStream: Number(form.maxUsesPerStream) || 1,
      cooldownSec: Number(form.cooldownSec) || 0,
      isActive: form.isActive,
      config: {},
    }
    setSaving(true)
    try {
      if (form.id) {
        await api.patch(`/creator/actions/${form.id}`, payload)
        toast.success('Action updated.')
      } else {
        await api.post('/creator/actions', payload)
        toast.success('Interactive action created.')
      }
      setOpen(false)
      await onRefresh()
    } catch (caught) {
      setFormError(errorMessage(caught))
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (action: InteractiveAction) => {
    try {
      await api.patch(`/creator/actions/${action.id}`, { isActive: !action.isActive })
      await queryClient.invalidateQueries({ queryKey: ['actions'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    }
  }

  const remove = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/creator/actions/${deleteTarget.id}`)
      toast.success('Action deleted.')
      setDeleteTarget(null)
      await queryClient.invalidateQueries({ queryKey: ['actions'] })
    } catch (caught) {
      toast.error(errorMessage(caught))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted">Actions trigger a special effect when a donation meets the minimum amount.</p>
        <Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>New action</Button>
      </div>

      {loading ? (
        <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-20 w-full rounded-2xl" />)}</div>
      ) : error ? (
        <div className="surface"><EmptyState icon={<Zap className="h-5 w-5" />} title="Failed to load actions" description={error instanceof Error ? error.message : 'Please try again.'} /></div>
      ) : !actions.length ? (
        <div className="surface">
          <EmptyState icon={<Zap className="h-5 w-5" />} title="No actions yet" description="Example: a Rp25,000 donation triggers a sound alert on the overlay." action={<Button size="sm" onClick={openCreate} leftIcon={<Plus className="h-3.5 w-3.5" />}>Create action</Button>} />
        </div>
      ) : (
        <div className="space-y-2">
          {actions.map((action) => (
            <article key={action.id} className={cn('surface flex flex-wrap items-center gap-3 p-3.5', !action.isActive && 'opacity-60')}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.06] text-ink">
                <Zap className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-[13px] font-semibold text-ink">{action.name}</p>
                  <Badge tone="brand">{actionTypeLabel[action.type]}</Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  Min. {formatIdr(action.minAmount)} · max {action.maxUsesPerStream}x per stream · cooldown {action.cooldownSec}s
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Switch checked={action.isActive} onChange={() => void toggle(action)} />
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(action)} aria-label="Edit action">
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleteTarget(action)} aria-label="Delete action">
                  <Trash2 className="h-3.5 w-3.5 text-coral" />
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onOpenChange={setOpen}
        title={form.id ? 'Edit action' : 'Interactive action'}
        description="Actions are triggered by the overlay system when a donation meets the requirement."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
            <Button size="sm" loading={saving} onClick={() => void submit()}>{form.id ? 'Save' : 'Create action'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <Field label="Name" required>
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={120} placeholder="Air horn alert" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type">
              <Select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as ActionType })}>
                {Object.entries(actionTypeLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </Field>
            <Field label="Minimum donation (IDR)" required>
              <Input type="number" min={1000} step={1000} value={form.minAmount} onChange={(event) => setForm({ ...form, minAmount: event.target.value })} />
            </Field>
            <Field label="Max per stream">
              <Input type="number" min={1} max={1000} value={form.maxUsesPerStream} onChange={(event) => setForm({ ...form, maxUsesPerStream: event.target.value })} />
            </Field>
            <Field label="Cooldown (seconds)">
              <Input type="number" min={0} max={86400} value={form.cooldownSec} onChange={(event) => setForm({ ...form, cooldownSec: event.target.value })} />
            </Field>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
            <Switch checked={form.isActive} onChange={(value) => setForm({ ...form, isActive: value })} label="Active" description="The action only triggers while active." />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(change) => !change && setDeleteTarget(null)}
        title="Delete action?"
        description="The action will be permanently deleted. Donation history is not affected."
        confirmLabel="Delete action"
        loading={deleting}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
